import type { Holding, MarketQuote, PersistedState, Watchlist } from '../types/stock.ts';

const STORAGE_KEY = 'stock_portfolio_app_v1';

export const DEFAULT_WATCHLISTS: Watchlist[] = [
  {
    id: 'core-global',
    name: 'Core Global',
    symbols: ['AAPL', 'NVDA', 'MSFT', 'TSM', 'ASML.AS', 'RELIANCE.NS'],
    createdAt: new Date().toISOString(),
  },
  {
    id: 'growth-tech',
    name: 'Growth & AI',
    symbols: ['GOOGL', 'AMZN', 'META', 'AVGO'],
    createdAt: new Date().toISOString(),
  },
];

export const DEFAULT_HOLDINGS: Record<string, Holding> = {
  AAPL: { symbol: 'AAPL', quantity: 10, avgCost: 212.5, buyDate: '2025-03-14', notes: 'Core US tech position' },
  NVDA: { symbol: 'NVDA', quantity: 12, avgCost: 118.4, buyDate: '2025-01-22', notes: 'Semiconductor exposure' },
  MSFT: { symbol: 'MSFT', quantity: 6, avgCost: 405.0, buyDate: '2025-02-08', notes: 'Cloud compounding' },
};

export function createInitialState(): PersistedState {
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  return {
    version: 1,
    watchlists: DEFAULT_WATCHLISTS,
    activeWatchlistId: DEFAULT_WATCHLISTS[0].id,
    holdings: DEFAULT_HOLDINGS,
    selectedSymbol: 'AAPL',
    theme: prefersDark ? 'dark' : 'light',
    cachedQuotes: {},
  };
}

export function loadPersistedState(): PersistedState {
  if (typeof window === 'undefined') return createInitialState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const watchlists =
      Array.isArray(parsed.watchlists) && parsed.watchlists.length > 0
        ? parsed.watchlists.filter(
            (w) => w && typeof w.id === 'string' && typeof w.name === 'string' && Array.isArray(w.symbols)
          )
        : DEFAULT_WATCHLISTS;

    const activeWatchlistId = watchlists.some((w) => w.id === parsed.activeWatchlistId)
      ? (parsed.activeWatchlistId as string)
      : watchlists[0].id;

    const holdings: Record<string, Holding> = {};
    if (parsed.holdings && typeof parsed.holdings === 'object') {
      for (const [key, val] of Object.entries(parsed.holdings)) {
        if (
          val &&
          typeof val.quantity === 'number' &&
          Number.isFinite(val.quantity) &&
          val.quantity > 0 &&
          typeof val.avgCost === 'number' &&
          Number.isFinite(val.avgCost) &&
          val.avgCost >= 0
        ) {
          holdings[key.toUpperCase()] = {
            symbol: key.toUpperCase(),
            quantity: val.quantity,
            avgCost: val.avgCost,
            buyDate: typeof val.buyDate === 'string' ? val.buyDate : undefined,
            notes: typeof val.notes === 'string' ? val.notes : undefined,
          };
        }
      }
    }

    const cachedQuotes: Record<string, MarketQuote> = {};
    if (parsed.cachedQuotes && typeof parsed.cachedQuotes === 'object') {
      for (const [k, q] of Object.entries(parsed.cachedQuotes)) {
        if (q && typeof q.price === 'number' && Number.isFinite(q.price) && q.price > 0) {
          cachedQuotes[k.toUpperCase()] = q;
        }
      }
    }

    return {
      version: 1,
      watchlists,
      activeWatchlistId,
      holdings,
      selectedSymbol:
        typeof parsed.selectedSymbol === 'string' && parsed.selectedSymbol.trim()
          ? parsed.selectedSymbol.toUpperCase()
          : watchlists[0].symbols[0] ?? 'AAPL',
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      cachedQuotes,
    };
  } catch {
    return createInitialState();
  }
}

export function savePersistedState(state: PersistedState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function parseImportedPortfolio(jsonText: string): {
  watchlists: Watchlist[];
  holdings: Record<string, Holding>;
} {
  const parsed = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid JSON format.');
  }
  const watchlists: Watchlist[] = Array.isArray(parsed.watchlists)
    ? parsed.watchlists
        .filter((w: any) => w && typeof w.name === 'string' && Array.isArray(w.symbols))
        .map((w: any, idx: number) => ({
          id: typeof w.id === 'string' && w.id ? w.id : `imported-${Date.now()}-${idx}`,
          name: String(w.name).trim().slice(0, 40) || `List ${idx + 1}`,
          symbols: Array.from(
            new Set(
              w.symbols
                .map((s: any) => String(s ?? '').trim().toUpperCase())
                .filter((s: string) => /^[A-Za-z0-9.\-^=]{1,20}$/.test(s))
            )
          ),
          createdAt: typeof w.createdAt === 'string' ? w.createdAt : new Date().toISOString(),
        }))
    : [];

  if (watchlists.length === 0) {
    throw new Error('Backup file must contain at least one valid watchlist.');
  }

  const holdings: Record<string, Holding> = {};
  if (parsed.holdings && typeof parsed.holdings === 'object') {
    for (const [k, v] of Object.entries<any>(parsed.holdings)) {
      const sym = String(k).trim().toUpperCase();
      if (
        /^[A-Za-z0-9.\-^=]{1,20}$/.test(sym) &&
        v &&
        Number.isFinite(Number(v.quantity)) &&
        Number(v.quantity) > 0 &&
        Number.isFinite(Number(v.avgCost)) &&
        Number(v.avgCost) >= 0
      ) {
        holdings[sym] = {
          symbol: sym,
          quantity: Number(v.quantity),
          avgCost: Number(v.avgCost),
          buyDate: typeof v.buyDate === 'string' ? v.buyDate : undefined,
          notes: typeof v.notes === 'string' ? v.notes : undefined,
        };
      }
    }
  }

  return { watchlists, holdings };
}
