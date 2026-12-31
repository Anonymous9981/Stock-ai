import { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, LineChart, Plus, Search, Briefcase } from 'lucide-react';
import type { ChartRange, ChartResponse, Holding, MarketQuote, Watchlist } from '../types/stock.ts';
import {
  formatMoney,
  formatSignedMoney,
  formatSignedPercent,
  formatVolume,
  normalizeToUsd,
} from '../lib/format.ts';
import { PriceChart } from './PriceChart.tsx';
import { Sparkline } from './Sparkline.tsx';

interface OverviewViewProps {
  watchlists: Watchlist[];
  activeWatchlist: Watchlist;
  onSelectWatchlist: (id: string) => void;
  quotes: Record<string, MarketQuote>;
  quotesLoading: boolean;
  holdings: Record<string, Holding>;
  fxRates: Record<string, number>;
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  chart: ChartResponse | null;
  chartLoading: boolean;
  chartError: string | null;
  chartRange: ChartRange;
  onRangeChange: (range: ChartRange) => void;
  onRetryChart: () => void;
  onOpenSearch: () => void;
  onEditHolding: (symbol: string) => void;
  onOpenPredictive: (symbol: string) => void;
  isDark: boolean;
}

export function OverviewView({
  watchlists,
  activeWatchlist,
  onSelectWatchlist,
  quotes,
  quotesLoading,
  holdings,
  fxRates,
  selectedSymbol,
  onSelectSymbol,
  chart,
  chartLoading,
  chartError,
  chartRange,
  onRangeChange,
  onRetryChart,
  onOpenSearch,
  onEditHolding,
  onOpenPredictive,
  isDark,
}: OverviewViewProps) {
  const [filterText, setFilterText] = useState('');

  const metrics = useMemo(() => {
    let totalValueUsd = 0;
    let totalCostUsd = 0;
    let dayPnlUsd = 0;
    let holdingsCount = 0;
    let missingFx = false;

    for (const h of Object.values(holdings)) {
      const q = quotes[h.symbol];
      if (!q) continue;
      const valNative = h.quantity * q.price;
      const costNative = h.quantity * h.avgCost;
      const dayNative = h.quantity * q.change;
      const valUsd = normalizeToUsd(valNative, q.currency, fxRates);
      const costUsd = normalizeToUsd(costNative, q.currency, fxRates);
      const dayUsd = normalizeToUsd(dayNative, q.currency, fxRates);
      if (valUsd === null || costUsd === null || dayUsd === null) {
        missingFx = true;
        continue;
      }
      totalValueUsd += valUsd;
      totalCostUsd += costUsd;
      dayPnlUsd += dayUsd;
      holdingsCount += 1;
    }

    const totalPnlUsd = totalValueUsd - totalCostUsd;
    const totalPnlPct = totalCostUsd > 0 ? (totalPnlUsd / totalCostUsd) * 100 : 0;
    const prevValueUsd = totalValueUsd - dayPnlUsd;
    const dayPnlPct = prevValueUsd > 0 ? (dayPnlUsd / prevValueUsd) * 100 : 0;

    let topMover: MarketQuote | null = null;
    for (const sym of activeWatchlist.symbols) {
      const q = quotes[sym];
      if (!q) continue;
      if (!topMover || Math.abs(q.changePercent) > Math.abs(topMover.changePercent)) {
        topMover = q;
      }
    }

    return {
      totalValueUsd,
      totalPnlUsd,
      totalPnlPct,
      dayPnlUsd,
      dayPnlPct,
      holdingsCount,
      missingFx,
      topMover,
    };
  }, [holdings, quotes, fxRates, activeWatchlist.symbols]);

  const filteredSymbols = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return activeWatchlist.symbols;
    return activeWatchlist.symbols.filter((sym) => {
      const quote = quotes[sym];
      return sym.toLowerCase().includes(q) || (quote?.shortName?.toLowerCase().includes(q) ?? false);
    });
  }, [activeWatchlist.symbols, filterText, quotes]);

  const activeQuote = quotes[selectedSymbol] ?? null;
  const activeHolding = holdings[selectedSymbol] ?? null;
  const displayPrice = activeQuote?.price ?? chart?.regularMarketPrice ?? 0;
  const displayCurrency = activeQuote?.currency ?? chart?.currency ?? 'USD';
  const displayChange = activeQuote?.change ?? 0;
  const displayPct = activeQuote?.changePercent ?? 0;
  const isUp = displayChange >= 0;

  return (
    <div className="flex flex-col gap-5 sm:gap-6 min-w-0">
      {/* Full-width 4-column KPI strip */}
      <section aria-label="Portfolio summary" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="glass-drop rounded-3xl p-5 min-w-0">
          <div className="text-xs font-medium text-[var(--ink-muted)] truncate">
            Portfolio Value {metrics.missingFx ? '(USD subset)' : '(USD)'}
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-[var(--ink-primary)] truncate">
            {metrics.holdingsCount > 0 ? formatMoney(metrics.totalValueUsd, 'USD') : '—'}
          </div>
          <div className="mt-1.5 text-xs text-[var(--ink-muted)] truncate">
            {metrics.holdingsCount} tracked {metrics.holdingsCount === 1 ? 'position' : 'positions'}
          </div>
        </div>

        <div className="glass-drop rounded-3xl p-5 min-w-0">
          <div className="text-xs font-medium text-[var(--ink-muted)] truncate">Day&apos;s Change</div>
          <div
            className={`mt-2 font-mono tabular-nums text-2xl font-semibold truncate ${
              metrics.holdingsCount === 0
                ? 'text-[var(--ink-primary)]'
                : metrics.dayPnlUsd >= 0
                  ? 'text-[var(--gain)]'
                  : 'text-[var(--loss)]'
            }`}
          >
            {metrics.holdingsCount > 0 ? formatSignedMoney(metrics.dayPnlUsd, 'USD') : '—'}
          </div>
          <div className="mt-1.5 flex items-center gap-1 text-xs font-mono tabular-nums text-[var(--ink-secondary)]">
            {metrics.holdingsCount > 0 ? (
              <>
                {metrics.dayPnlUsd >= 0 ? (
                  <ArrowUpRight className="w-3.5 h-3.5 text-[var(--gain)] shrink-0" />
                ) : (
                  <ArrowDownRight className="w-3.5 h-3.5 text-[var(--loss)] shrink-0" />
                )}
                <span>{formatSignedPercent(metrics.dayPnlPct)} today</span>
              </>
            ) : (
              <span className="font-sans text-[var(--ink-muted)]">Add holdings to track</span>
            )}
          </div>
        </div>

        <div className="glass-drop rounded-3xl p-5 min-w-0">
          <div className="text-xs font-medium text-[var(--ink-muted)] truncate">Total Unrealized P&amp;L</div>
          <div
            className={`mt-2 font-mono tabular-nums text-2xl font-semibold truncate ${
              metrics.holdingsCount === 0
                ? 'text-[var(--ink-primary)]'
                : metrics.totalPnlUsd >= 0
                  ? 'text-[var(--gain)]'
                  : 'text-[var(--loss)]'
            }`}
          >
            {metrics.holdingsCount > 0 ? formatSignedMoney(metrics.totalPnlUsd, 'USD') : '—'}
          </div>
          <div className="mt-1.5 flex items-center gap-1 text-xs font-mono tabular-nums text-[var(--ink-secondary)]">
            {metrics.holdingsCount > 0 ? (
              <>
                {metrics.totalPnlUsd >= 0 ? (
                  <ArrowUpRight className="w-3.5 h-3.5 text-[var(--gain)] shrink-0" />
                ) : (
                  <ArrowDownRight className="w-3.5 h-3.5 text-[var(--loss)] shrink-0" />
                )}
                <span>{formatSignedPercent(metrics.totalPnlPct)} overall</span>
              </>
            ) : (
              <span className="font-sans text-[var(--ink-muted)]">Based on avg buy cost</span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => metrics.topMover && onSelectSymbol(metrics.topMover.symbol)}
          className="glass-drop rounded-3xl p-5 min-w-0 text-left hover:shadow-[var(--glass-shadow-hover)] cursor-pointer transition-all"
        >
          <div className="text-xs font-medium text-[var(--ink-muted)] truncate">Top Mover · {activeWatchlist.name}</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-[var(--ink-primary)] truncate">
            {metrics.topMover ? metrics.topMover.symbol : '—'}
          </div>
          <div
            className={`mt-1.5 text-xs font-mono tabular-nums flex items-center gap-1 truncate ${
              !metrics.topMover
                ? 'text-[var(--ink-muted)]'
                : metrics.topMover.changePercent >= 0
                  ? 'text-[var(--gain)]'
                  : 'text-[var(--loss)]'
            }`}
          >
            {metrics.topMover ? (
              <>
                {metrics.topMover.changePercent >= 0 ? (
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <ArrowDownRight className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>
                  {formatSignedPercent(metrics.topMover.changePercent)} · {formatMoney(metrics.topMover.price, metrics.topMover.currency)}
                </span>
              </>
            ) : (
              <span>Waiting for quotes</span>
            )}
          </div>
        </button>
      </section>

      {/* Main 12-col workspace split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch min-w-0">
        {/* Left 8-col Hero Chart Card */}
        <section className="lg:col-span-8 glass-drop rounded-3xl p-5 sm:p-6 flex flex-col gap-5 min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 min-w-0">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 min-w-0">
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink-primary)] truncate">
                  {selectedSymbol}
                </h2>
                <span className="text-sm text-[var(--ink-secondary)] truncate max-w-full">
                  {activeQuote?.shortName ?? chart?.shortName ?? 'Loading company…'}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--ink-muted)]">
                <span>{activeQuote?.exchange ?? chart?.exchange ?? 'Global'}</span>
                <span aria-hidden="true">·</span>
                <span>{displayCurrency}</span>
                {activeQuote?.source && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{activeQuote.source === 'yahoo' ? 'Yahoo Finance' : 'Stooq EOD'}</span>
                  </>
                )}
                {activeHolding && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[var(--ink-secondary)]">{activeHolding.quantity} sh held</span>
                  </>
                )}
              </div>

              <div className="mt-3.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-mono tabular-nums text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--ink-primary)]">
                  {displayPrice > 0 ? formatMoney(displayPrice, displayCurrency) : '—'}
                </span>
                {displayPrice > 0 && (
                  <span
                    className={`inline-flex items-center gap-1 font-mono tabular-nums text-sm font-medium ${
                      isUp ? 'text-[var(--gain)]' : 'text-[var(--loss)]'
                    }`}
                  >
                    {isUp ? <ArrowUpRight className="w-4 h-4 shrink-0" /> : <ArrowDownRight className="w-4 h-4 shrink-0" />}
                    {formatSignedMoney(displayChange, displayCurrency)} ({formatSignedPercent(displayPct)})
                  </span>
                )}
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onEditHolding(selectedSymbol)}
                className="glass-control min-h-[40px] px-3.5 rounded-xl text-xs font-medium text-[var(--ink-primary)] hover:bg-white/60 dark:hover:bg-white/10 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Briefcase className="w-3.5 h-3.5 shrink-0" />
                {activeHolding ? 'Edit Position' : 'Track Holding'}
              </button>
              <button
                type="button"
                onClick={() => onOpenPredictive(selectedSymbol)}
                className="min-h-[40px] px-3.5 rounded-xl bg-[var(--accent)] text-white text-xs font-medium hover:bg-[var(--accent-hover)] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
              >
                <LineChart className="w-3.5 h-3.5 shrink-0" />
                Analyze Outlook
              </button>
            </div>
          </div>

          <PriceChart
            chart={chart}
            loading={chartLoading}
            error={chartError}
            range={chartRange}
            onRangeChange={onRangeChange}
            onRetry={onRetryChart}
            isDark={isDark}
          />

          {/* Clean unboxed bottom stats strip separated by hairline */}
          <div className="glass-divider-t pt-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="min-w-0">
              <div className="text-xs text-[var(--ink-muted)]">Day Range</div>
              <div className="mt-1 font-mono tabular-nums text-xs sm:text-sm font-medium text-[var(--ink-primary)] truncate">
                {activeQuote
                  ? `${formatMoney(activeQuote.dayLow, displayCurrency)} – ${formatMoney(activeQuote.dayHigh, displayCurrency)}`
                  : '—'}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-xs text-[var(--ink-muted)]">52-Week Range</div>
              <div className="mt-1 font-mono tabular-nums text-xs sm:text-sm font-medium text-[var(--ink-primary)] truncate">
                {activeQuote || chart
                  ? `${formatMoney(activeQuote?.fiftyTwoWeekLow ?? chart?.fiftyTwoWeekLow, displayCurrency)} – ${formatMoney(activeQuote?.fiftyTwoWeekHigh ?? chart?.fiftyTwoWeekHigh, displayCurrency)}`
                  : '—'}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-xs text-[var(--ink-muted)]">Volume</div>
              <div className="mt-1 font-mono tabular-nums text-xs sm:text-sm font-medium text-[var(--ink-primary)] truncate">
                {activeQuote ? formatVolume(activeQuote.volume) : '—'}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-xs text-[var(--ink-muted)]">Tech Signal</div>
              <div
                className={`mt-1 text-xs sm:text-sm font-semibold truncate ${
                  chart?.summary.overallBias === 'Bullish'
                    ? 'text-[var(--gain)]'
                    : chart?.summary.overallBias === 'Bearish'
                      ? 'text-[var(--loss)]'
                      : 'text-[var(--neutral-sig)]'
                }`}
              >
                {chart
                  ? `${chart.summary.overallBias} (${chart.summary.bullishCount}/${chart.summary.signals.length})`
                  : '—'}
              </div>
            </div>
          </div>
        </section>

        {/* Right 4-col Watchlist Panel */}
        <aside className="lg:col-span-4 glass-drop rounded-3xl p-5 flex flex-col gap-4 min-w-0">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <select
              aria-label="Switch active watchlist"
              value={activeWatchlist.id}
              onChange={(e) => onSelectWatchlist(e.target.value)}
              className="glass-input rounded-xl px-3 min-h-[38px] text-sm font-semibold text-[var(--ink-primary)] min-w-0 flex-1 max-w-[200px]"
            >
              {watchlists.map((w) => (
                <option key={w.id} value={w.id} className="bg-white dark:bg-slate-900">
                  {w.name} ({w.symbols.length})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={onOpenSearch}
              className="min-h-[38px] px-3 rounded-xl glass-control text-xs font-medium text-[var(--accent)] hover:bg-white/60 dark:hover:bg-white/10 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter list..."
              className="glass-input w-full rounded-xl pl-8 pr-3 min-h-[38px] text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
            />
          </div>

          <div className="flex-1 overflow-y-auto soft-scroll max-h-[420px] lg:max-h-[480px] -mx-2 px-2">
            {filteredSymbols.length === 0 ? (
              <div className="py-12 text-center flex flex-col items-center gap-3">
                <p className="text-sm text-[var(--ink-muted)]">
                  {activeWatchlist.symbols.length === 0
                    ? 'This watchlist is empty.'
                    : 'No stocks match your filter.'}
                </p>
                {activeWatchlist.symbols.length === 0 && (
                  <button
                    type="button"
                    onClick={onOpenSearch}
                    className="min-h-[40px] px-4 rounded-xl bg-[var(--accent)] text-white text-xs font-medium cursor-pointer"
                  >
                    Add First Stock
                  </button>
                )}
              </div>
            ) : (
              <ul className="flex flex-col divide-y divide-[var(--glass-divider)]">
                {filteredSymbols.map((sym) => {
                  const q = quotes[sym];
                  const active = sym === selectedSymbol;
                  const up = (q?.changePercent ?? 0) >= 0;
                  const held = Boolean(holdings[sym]);

                  return (
                    <li key={sym}>
                      <button
                        type="button"
                        onClick={() => onSelectSymbol(sym)}
                        className={`w-full py-3 px-2.5 rounded-2xl flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer min-h-[60px] min-w-0 ${
                          active
                            ? 'bg-sky-500/12 dark:bg-sky-400/14'
                            : 'hover:bg-white/35 dark:hover:bg-white/5'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-mono text-sm font-semibold text-[var(--ink-primary)] truncate">
                              {sym}
                            </span>
                            {held && (
                              <span className="text-[10px] font-medium text-[var(--accent)] shrink-0">
                                · Held
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[var(--ink-muted)] truncate mt-0.5">
                            {q?.shortName ?? (quotesLoading ? 'Loading…' : 'Unavailable')}
                          </div>
                        </div>

                        <div className="hidden sm:block xl:block shrink-0">
                          <Sparkline
                            data={q?.sparkline ?? []}
                            positive={up}
                            width={68}
                            height={26}
                          />
                        </div>

                        <div className="text-right shrink-0 min-w-[78px]">
                          <div className="font-mono tabular-nums text-sm font-semibold text-[var(--ink-primary)]">
                            {q ? formatMoney(q.price, q.currency) : '—'}
                          </div>
                          <div
                            className={`font-mono tabular-nums text-xs font-medium ${
                              !q ? 'text-[var(--ink-muted)]' : up ? 'text-[var(--gain)]' : 'text-[var(--loss)]'
                            }`}
                          >
                            {q ? formatSignedPercent(q.changePercent) : '—'}
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
