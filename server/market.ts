export interface OhlcvPoint {
  time: number; // unix seconds
  date: string; // ISO date label
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface MarketQuote {
  symbol: string;
  shortName: string;
  longName?: string;
  exchange: string;
  currency: string;
  marketState: string;
  price: number;
  previousClose: number;
  change: number;
  changePercent: number;
  dayHigh: number;
  dayLow: number;
  volume: number;
  fiftyTwoWeekHigh: number;
  fiftyTwoWeekLow: number;
  sparkline: number[];
  source: 'yahoo' | 'stooq';
  fetchedAt: number;
}

export interface SearchResult {
  symbol: string;
  name: string;
  exchange: string;
  type: string;
  score: number;
}

export interface RawChartResult {
  symbol: string;
  shortName: string;
  exchange: string;
  currency: string;
  marketState: string;
  regularMarketPrice: number;
  previousClose: number;
  fiftyTwoWeekHigh: number;
  fiftyTwoWeekLow: number;
  range: string;
  interval: string;
  points: OhlcvPoint[];
  source: 'yahoo' | 'stooq';
  fetchedAt: number;
}

const SYMBOL_REGEX = /^[A-Za-z0-9.\-^=]{1,20}$/;

export function sanitizeSymbol(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase();
  if (!cleaned || !SYMBOL_REGEX.test(cleaned)) {
    return null;
  }
  return cleaned;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

class TtlCache<T> {
  private store = new Map<string, CacheEntry<T>>();
  constructor(private readonly maxEntries = 500) {}

  get(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  set(key: string, value: T, ttlMs: number): void {
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey) this.store.delete(oldestKey);
    }
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
  }
}

const quoteCache = new TtlCache<MarketQuote>(400);
const chartCache = new TtlCache<RawChartResult>(250);
const searchCache = new TtlCache<SearchResult[]>(200);
const fxCache = new TtlCache<number>(100);

const YAHOO_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json,text/plain,*/*',
  'Accept-Language': 'en-US,en;q=0.9',
};

async function fetchWithTimeout(url: string, headers: Record<string, string>, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { headers, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchYahooJson(path: string): Promise<any> {
  const hosts = ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com'];
  let lastError: Error | null = null;
  for (const host of hosts) {
    try {
      const res = await fetchWithTimeout(`${host}${path}`, YAHOO_HEADERS, 8000);
      if (!res.ok) {
        lastError = new Error(`Yahoo HTTP ${res.status}`);
        continue;
      }
      return await res.json();
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }
  throw lastError ?? new Error('Yahoo Finance upstream unavailable');
}

function formatDateLabel(unixSeconds: number, isIntraday: boolean): string {
  const d = new Date(unixSeconds * 1000);
  if (isIntraday) {
    return d.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  }
  return d.toISOString().slice(0, 10);
}

function toStooqSymbol(symbol: string): string | null {
  if (symbol.includes('=')) return null;
  if (symbol.includes('.')) {
    const [base, suffix] = symbol.split('.');
    const map: Record<string, string> = {
      NS: 'in',
      BO: 'in',
      L: 'uk',
      DE: 'de',
      F: 'de',
      TO: 'ca',
      T: 'jp',
      HK: 'hk',
      PA: 'fr',
      AS: 'nl',
      MI: 'it',
      SW: 'ch',
      AX: 'au',
    };
    const stooqSuffix = map[suffix];
    if (!stooqSuffix) return null;
    return `${base.toLowerCase()}.${stooqSuffix}`;
  }
  return `${symbol.toLowerCase()}.us`;
}

async function fetchStooqDaily(symbol: string, rangeDays: number): Promise<RawChartResult> {
  const stooqSym = toStooqSymbol(symbol);
  if (!stooqSym) {
    throw new Error(`No fallback mapping for ${symbol}`);
  }
  const url = `https://stooq.com/q/d/l/?s=${encodeURIComponent(stooqSym)}&i=d`;
  const res = await fetchWithTimeout(url, { 'User-Agent': YAHOO_HEADERS['User-Agent'] }, 8000);
  if (!res.ok) throw new Error(`Stooq HTTP ${res.status}`);
  const csv = await res.text();
  const lines = csv.trim().split('\n');
  if (lines.length < 3 || lines[0].toLowerCase().includes('no data')) {
    throw new Error(`No Stooq data for ${symbol}`);
  }

  const allPoints: OhlcvPoint[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',');
    if (cols.length < 5) continue;
    const dateStr = cols[0];
    const open = Number(cols[1]);
    const high = Number(cols[2]);
    const low = Number(cols[3]);
    const close = Number(cols[4]);
    const volume = Number(cols[5] ?? 0);
    if (!Number.isFinite(close) || close <= 0) continue;
    const unix = Math.floor(new Date(`${dateStr}T16:00:00Z`).getTime() / 1000);
    allPoints.push({ time: unix, date: dateStr, open, high, low, close, volume: Number.isFinite(volume) ? volume : 0 });
  }

  if (allPoints.length === 0) throw new Error(`Empty Stooq series for ${symbol}`);
  const sliceCount = Math.max(20, Math.min(allPoints.length, rangeDays));
  const points = allPoints.slice(-sliceCount);
  const last = points[points.length - 1];
  const prev = points.length >= 2 ? points[points.length - 2] : last;
  const yearPoints = allPoints.slice(-252);
  const fiftyTwoWeekHigh = Math.max(...yearPoints.map((p) => p.high));
  const fiftyTwoWeekLow = Math.min(...yearPoints.map((p) => p.low));

  return {
    symbol,
    shortName: symbol,
    exchange: symbol.includes('.') ? symbol.split('.')[1] : 'US',
    currency: symbol.endsWith('.NS') || symbol.endsWith('.BO') ? 'INR' : symbol.endsWith('.L') ? 'GBP' : symbol.endsWith('.DE') || symbol.endsWith('.AS') || symbol.endsWith('.PA') ? 'EUR' : symbol.endsWith('.T') ? 'JPY' : 'USD',
    marketState: 'CLOSED',
    regularMarketPrice: last.close,
    previousClose: prev.close,
    fiftyTwoWeekHigh,
    fiftyTwoWeekLow,
    range: `${rangeDays}d`,
    interval: '1d',
    points,
    source: 'stooq',
    fetchedAt: Date.now(),
  };
}

function rangeToYahooParams(rangeKey: string): { range: string; interval: string; isIntraday: boolean; fallbackDays: number } {
  switch (rangeKey.toUpperCase()) {
    case '1D':
      return { range: '1d', interval: '5m', isIntraday: true, fallbackDays: 5 };
    case '5D':
      return { range: '5d', interval: '15m', isIntraday: true, fallbackDays: 7 };
    case '1M':
      return { range: '1mo', interval: '1d', isIntraday: false, fallbackDays: 30 };
    case '3M':
      return { range: '3mo', interval: '1d', isIntraday: false, fallbackDays: 90 };
    case '6M':
      return { range: '6mo', interval: '1d', isIntraday: false, fallbackDays: 180 };
    case '1Y':
      return { range: '1y', interval: '1d', isIntraday: false, fallbackDays: 260 };
    case '5Y':
      return { range: '5y', interval: '1wk', isIntraday: false, fallbackDays: 1300 };
    default:
      return { range: '3mo', interval: '1d', isIntraday: false, fallbackDays: 90 };
  }
}

export async function fetchChartRaw(rawSymbol: string, rangeKey = '3M'): Promise<RawChartResult> {
  const symbol = sanitizeSymbol(rawSymbol);
  if (!symbol) throw new Error('Invalid ticker symbol');

  const key = `${symbol}:${rangeKey.toUpperCase()}`;
  const cached = chartCache.get(key);
  if (cached) return cached;

  const params = rangeToYahooParams(rangeKey);
  const ttlMs = params.isIntraday ? 60_000 : 10 * 60_000;

  try {
    const json = await fetchYahooJson(
      `/v8/finance/chart/${encodeURIComponent(symbol)}?range=${params.range}&interval=${params.interval}&includePrePost=false`
    );
    const result = json?.chart?.result?.[0];
    if (!result) throw new Error(`No chart data returned for ${symbol}`);

    const meta = result.meta ?? {};
    const timestamps: number[] = Array.isArray(result.timestamp) ? result.timestamp : [];
    const quote = result.indicators?.quote?.[0] ?? {};
    const opens: Array<number | null> = quote.open ?? [];
    const highs: Array<number | null> = quote.high ?? [];
    const lows: Array<number | null> = quote.low ?? [];
    const closes: Array<number | null> = quote.close ?? [];
    const volumes: Array<number | null> = quote.volume ?? [];

    const points: OhlcvPoint[] = [];
    for (let i = 0; i < timestamps.length; i++) {
      const c = closes[i];
      if (typeof c !== 'number' || !Number.isFinite(c) || c <= 0) continue;
      const o = typeof opens[i] === 'number' && Number.isFinite(opens[i]!) ? opens[i]! : c;
      const h = typeof highs[i] === 'number' && Number.isFinite(highs[i]!) ? highs[i]! : Math.max(o, c);
      const l = typeof lows[i] === 'number' && Number.isFinite(lows[i]!) ? lows[i]! : Math.min(o, c);
      const v = typeof volumes[i] === 'number' && Number.isFinite(volumes[i]!) ? volumes[i]! : 0;
      points.push({
        time: timestamps[i],
        date: formatDateLabel(timestamps[i], params.isIntraday),
        open: Number(o.toFixed(4)),
        high: Number(h.toFixed(4)),
        low: Number(l.toFixed(4)),
        close: Number(c.toFixed(4)),
        volume: Math.max(0, Math.round(v)),
      });
    }

    if (points.length === 0) throw new Error(`No valid price bars for ${symbol}`);

    const lastClose = points[points.length - 1].close;
    const price = Number.isFinite(meta.regularMarketPrice) ? Number(meta.regularMarketPrice) : lastClose;
    const prevClose = Number.isFinite(meta.chartPreviousClose)
      ? Number(meta.chartPreviousClose)
      : Number.isFinite(meta.previousClose)
        ? Number(meta.previousClose)
        : points[0].close;

    const payload: RawChartResult = {
      symbol: meta.symbol ?? symbol,
      shortName: meta.shortName ?? meta.longName ?? symbol,
      exchange: meta.fullExchangeName ?? meta.exchangeName ?? 'Global',
      currency: meta.currency ?? 'USD',
      marketState: meta.marketState ?? 'REGULAR',
      regularMarketPrice: price,
      previousClose: prevClose,
      fiftyTwoWeekHigh: Number.isFinite(meta.fiftyTwoWeekHigh)
        ? Number(meta.fiftyTwoWeekHigh)
        : Math.max(...points.map((p) => p.high)),
      fiftyTwoWeekLow: Number.isFinite(meta.fiftyTwoWeekLow)
        ? Number(meta.fiftyTwoWeekLow)
        : Math.min(...points.map((p) => p.low)),
      range: rangeKey.toUpperCase(),
      interval: params.interval,
      points,
      source: 'yahoo',
      fetchedAt: Date.now(),
    };

    chartCache.set(key, payload, ttlMs);
    return payload;
  } catch (yahooErr) {
    // Fallback to Stooq for daily historical bars
    try {
      const stooq = await fetchStooqDaily(symbol, params.fallbackDays);
      chartCache.set(key, stooq, 15 * 60_000);
      return stooq;
    } catch {
      throw yahooErr instanceof Error ? yahooErr : new Error(`Failed to fetch ${symbol}`);
    }
  }
}

export async function fetchSingleQuote(rawSymbol: string): Promise<MarketQuote> {
  const symbol = sanitizeSymbol(rawSymbol);
  if (!symbol) throw new Error('Invalid ticker symbol');

  const cached = quoteCache.get(symbol);
  if (cached) return cached;

  try {
    const json = await fetchYahooJson(
      `/v8/finance/chart/${encodeURIComponent(symbol)}?range=5d&interval=1h&includePrePost=false`
    );
    const result = json?.chart?.result?.[0];
    if (!result) throw new Error(`Ticker ${symbol} not found`);

    const meta = result.meta ?? {};
    const closesRaw: Array<number | null> = result.indicators?.quote?.[0]?.close ?? [];
    const sparkline = closesRaw
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0)
      .slice(-28)
      .map((v) => Number(v.toFixed(4)));

    const price = Number.isFinite(meta.regularMarketPrice)
      ? Number(meta.regularMarketPrice)
      : sparkline[sparkline.length - 1] ?? 0;

    if (price <= 0) throw new Error(`Invalid price for ${symbol}`);

    const previousClose = Number.isFinite(meta.previousClose)
      ? Number(meta.previousClose)
      : Number.isFinite(meta.chartPreviousClose)
        ? Number(meta.chartPreviousClose)
        : sparkline[0] ?? price;

    const change = price - previousClose;
    const changePercent = previousClose > 0 ? (change / previousClose) * 100 : 0;

    const quote: MarketQuote = {
      symbol: meta.symbol ?? symbol,
      shortName: meta.shortName ?? meta.longName ?? symbol,
      longName: meta.longName,
      exchange: meta.fullExchangeName ?? meta.exchangeName ?? 'Global',
      currency: meta.currency ?? 'USD',
      marketState: meta.marketState ?? 'REGULAR',
      price: Number(price.toFixed(4)),
      previousClose: Number(previousClose.toFixed(4)),
      change: Number(change.toFixed(4)),
      changePercent: Number(changePercent.toFixed(2)),
      dayHigh: Number.isFinite(meta.regularMarketDayHigh) ? Number(meta.regularMarketDayHigh) : price,
      dayLow: Number.isFinite(meta.regularMarketDayLow) ? Number(meta.regularMarketDayLow) : price,
      volume: Number.isFinite(meta.regularMarketVolume) ? Math.round(Number(meta.regularMarketVolume)) : 0,
      fiftyTwoWeekHigh: Number.isFinite(meta.fiftyTwoWeekHigh) ? Number(meta.fiftyTwoWeekHigh) : price,
      fiftyTwoWeekLow: Number.isFinite(meta.fiftyTwoWeekLow) ? Number(meta.fiftyTwoWeekLow) : price,
      sparkline: sparkline.length >= 2 ? sparkline : [previousClose, price],
      source: 'yahoo',
      fetchedAt: Date.now(),
    };

    quoteCache.set(symbol, quote, 45_000);
    return quote;
  } catch (yahooErr) {
    // Fallback to Stooq
    const stooq = await fetchStooqDaily(symbol, 30);
    const last = stooq.points[stooq.points.length - 1];
    const prev = stooq.points.length >= 2 ? stooq.points[stooq.points.length - 2] : last;
    const change = last.close - prev.close;
    const changePercent = prev.close > 0 ? (change / prev.close) * 100 : 0;

    const fallbackQuote: MarketQuote = {
      symbol,
      shortName: stooq.shortName,
      exchange: stooq.exchange,
      currency: stooq.currency,
      marketState: 'CLOSED',
      price: last.close,
      previousClose: prev.close,
      change: Number(change.toFixed(4)),
      changePercent: Number(changePercent.toFixed(2)),
      dayHigh: last.high,
      dayLow: last.low,
      volume: last.volume,
      fiftyTwoWeekHigh: stooq.fiftyTwoWeekHigh,
      fiftyTwoWeekLow: stooq.fiftyTwoWeekLow,
      sparkline: stooq.points.slice(-24).map((p) => p.close),
      source: 'stooq',
      fetchedAt: Date.now(),
    };

    quoteCache.set(symbol, fallbackQuote, 120_000);
    return fallbackQuote;
  }
}

export async function fetchBatchQuotes(rawSymbols: string[]): Promise<{
  quotes: Record<string, MarketQuote>;
  errors: Record<string, string>;
}> {
  const unique = Array.from(
    new Set(rawSymbols.map((s) => sanitizeSymbol(s)).filter((s): s is string => Boolean(s)))
  ).slice(0, 60);

  const quotes: Record<string, MarketQuote> = {};
  const errors: Record<string, string> = {};

  // Concurrency limit of 6 to avoid throttling free public APIs
  const concurrency = 6;
  for (let i = 0; i < unique.length; i += concurrency) {
    const chunk = unique.slice(i, i + concurrency);
    const results = await Promise.allSettled(chunk.map((sym) => fetchSingleQuote(sym)));
    results.forEach((res, idx) => {
      const sym = chunk[idx];
      if (res.status === 'fulfilled') {
        quotes[sym] = res.value;
      } else {
        errors[sym] = res.reason instanceof Error ? res.reason.message : 'Quote unavailable';
      }
    });
  }

  return { quotes, errors };
}

export async function searchTickers(query: string): Promise<SearchResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 1) return [];
  const cacheKey = trimmed.toLowerCase();
  const cached = searchCache.get(cacheKey);
  if (cached) return cached;

  const json = await fetchYahooJson(
    `/v1/finance/search?q=${encodeURIComponent(trimmed)}&quotesCount=12&newsCount=0&listsCount=0`
  );
  const rawQuotes: any[] = Array.isArray(json?.quotes) ? json.quotes : [];
  const results: SearchResult[] = rawQuotes
    .filter((q) => q?.symbol && ['EQUITY', 'ETF', 'INDEX', 'MUTUALFUND', 'ADR'].includes(q.quoteType))
    .map((q) => ({
      symbol: String(q.symbol),
      name: String(q.shortname ?? q.longname ?? q.symbol),
      exchange: String(q.exchDisp ?? q.exchange ?? 'Global'),
      type: String(q.typeDisp ?? q.quoteType ?? 'Equity'),
      score: Number(q.score ?? 0),
    }));

  searchCache.set(cacheKey, results, 5 * 60_000);
  return results;
}

export async function fetchFxRatesToUsd(currencies: string[]): Promise<Record<string, number>> {
  const rates: Record<string, number> = { USD: 1 };
  const unique = Array.from(
    new Set(currencies.map((c) => c.trim().toUpperCase()).filter((c) => /^[A-Z]{3}$/.test(c) && c !== 'USD'))
  ).slice(0, 20);

  await Promise.allSettled(
    unique.map(async (curr) => {
      const cached = fxCache.get(curr);
      if (cached !== null) {
        rates[curr] = cached;
        return;
      }
      // Special handling for GBX (pence)
      if (curr === 'GBX') {
        const gbp = await fetchFxRatesToUsd(['GBP']);
        if (gbp.GBP) {
          rates.GBX = gbp.GBP / 100;
          fxCache.set('GBX', rates.GBX, 15 * 60_000);
        }
        return;
      }
      try {
        const pair = `${curr}USD=X`;
        const q = await fetchSingleQuote(pair);
        if (q.price > 0) {
          rates[curr] = q.price;
          fxCache.set(curr, q.price, 15 * 60_000);
          return;
        }
      } catch {
        // try inverse pair
      }
      try {
        const inv = `USD${curr}=X`;
        const q = await fetchSingleQuote(inv);
        if (q.price > 0) {
          rates[curr] = 1 / q.price;
          fxCache.set(curr, rates[curr], 15 * 60_000);
        }
      } catch {
        // omit unavailable FX rate
      }
    })
  );

  return rates;
}
