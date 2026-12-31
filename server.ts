import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  fetchBatchQuotes,
  fetchChartRaw,
  fetchFxRatesToUsd,
  sanitizeSymbol,
  searchTickers,
} from './server/market.ts';
import { computeTechnicals } from './server/technicals.ts';
import { generateStockOutlook } from './server/ai.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '512kb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/search', async (req, res) => {
  const q = String(req.query.q ?? '').trim();
  if (!q) {
    res.json({ results: [] });
    return;
  }
  try {
    const results = await searchTickers(q);
    res.json({ results });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Ticker search failed';
    res.status(502).json({ error: message, results: [] });
  }
});

app.get('/api/quotes/batch', async (req, res) => {
  const raw = String(req.query.symbols ?? '');
  const list = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (list.length === 0) {
    res.json({ quotes: {}, errors: {} });
    return;
  }

  try {
    const data = await fetchBatchQuotes(list);
    res.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load stock quotes';
    res.status(502).json({ error: message });
  }
});

app.get('/api/chart', async (req, res) => {
  const rawSym = String(req.query.symbol ?? '');
  const range = String(req.query.range ?? '3M').toUpperCase();
  const symbol = sanitizeSymbol(rawSym);
  if (!symbol) {
    res.status(400).json({ error: 'Please provide a valid ticker symbol.' });
    return;
  }

  try {
    const raw = await fetchChartRaw(symbol, range);
    const { enriched, summary } = computeTechnicals(
      raw.points,
      raw.fiftyTwoWeekHigh,
      raw.fiftyTwoWeekLow
    );
    res.json({
      symbol: raw.symbol,
      shortName: raw.shortName,
      exchange: raw.exchange,
      currency: raw.currency,
      marketState: raw.marketState,
      regularMarketPrice: raw.regularMarketPrice,
      previousClose: raw.previousClose,
      fiftyTwoWeekHigh: raw.fiftyTwoWeekHigh,
      fiftyTwoWeekLow: raw.fiftyTwoWeekLow,
      range: raw.range,
      interval: raw.interval,
      source: raw.source,
      fetchedAt: raw.fetchedAt,
      points: enriched,
      summary,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : `Unable to load chart data for ${symbol}`;
    res.status(502).json({ error: message });
  }
});

app.get('/api/fx', async (req, res) => {
  const raw = String(req.query.currencies ?? '');
  const currencies = raw
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);

  try {
    const rates = await fetchFxRatesToUsd(currencies);
    res.json({ rates, fetchedAt: Date.now() });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'FX lookup failed';
    res.status(502).json({ error: message, rates: { USD: 1 } });
  }
});

app.post('/api/analyze', async (req, res) => {
  const symbol = sanitizeSymbol(String(req.body?.symbol ?? ''));
  const horizonRaw = String(req.body?.horizon ?? '1-3 Months');
  const horizon: '1-3 Months' | '6-12 Months' =
    horizonRaw === '6-12 Months' ? '6-12 Months' : '1-3 Months';

  if (!symbol) {
    res.status(400).json({ error: 'A valid stock ticker symbol is required.' });
    return;
  }

  try {
    const range = horizon === '6-12 Months' ? '1Y' : '3M';
    const raw = await fetchChartRaw(symbol, range);
    const { summary } = computeTechnicals(
      raw.points,
      raw.fiftyTwoWeekHigh,
      raw.fiftyTwoWeekLow
    );

    const changePercent =
      raw.previousClose > 0
        ? ((raw.regularMarketPrice - raw.previousClose) / raw.previousClose) * 100
        : 0;

    const outlook = await generateStockOutlook({
      symbol: raw.symbol,
      companyName: raw.shortName,
      exchange: raw.exchange,
      currency: raw.currency,
      currentPrice: raw.regularMarketPrice,
      changePercent,
      fiftyTwoWeekHigh: raw.fiftyTwoWeekHigh,
      fiftyTwoWeekLow: raw.fiftyTwoWeekLow,
      rangeLabel: range,
      horizon,
      summary,
    });

    res.json({ outlook, summary });
  } catch (err: any) {
    const msg = err?.message || 'Failed to generate AI price outlook.';
    const status =
      typeof err?.status === 'number' && err.status >= 400 && err.status < 600
        ? err.status
        : msg.includes('GEMINI_API_KEY')
          ? 500
          : 502;
    res.status(status).json({ error: msg });
  }
});

async function startServer() {
  const port = Number(process.env.PORT ?? 3000);
  const distDir = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Stock Portfolio server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
