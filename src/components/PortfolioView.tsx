import { useMemo, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { ArrowDown, ArrowUp, Edit3, LineChart, Plus, Trash2 } from 'lucide-react';
import type { Holding, MarketQuote, SortDir, SortField } from '../types/stock.ts';
import {
  formatMoney,
  formatSignedMoney,
  formatSignedPercent,
  normalizeToUsd,
} from '../lib/format.ts';

interface PortfolioViewProps {
  holdings: Record<string, Holding>;
  quotes: Record<string, MarketQuote>;
  fxRates: Record<string, number>;
  onEditHolding: (symbol: string) => void;
  onRemoveHolding: (symbol: string) => void;
  onOpenSearch: () => void;
  onOpenPredictive: (symbol: string) => void;
  isDark: boolean;
}

const SLICE_COLORS = ['#0284c7', '#0891b2', '#059669', '#6366f1', '#0ea5e9', '#14b8a6', '#8b5cf6', '#f59e0b'];

export function PortfolioView({
  holdings,
  quotes,
  fxRates,
  onEditHolding,
  onRemoveHolding,
  onOpenSearch,
  onOpenPredictive,
  isDark,
}: PortfolioViewProps) {
  const [sortField, setSortField] = useState<SortField>('marketValue');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  const rowsData = useMemo(() => {
    const list = Object.values(holdings).map((h) => {
      const q = quotes[h.symbol];
      const currency = q?.currency ?? 'USD';
      const price = q?.price ?? 0;
      const marketValue = q ? h.quantity * price : 0;
      const costBasis = h.quantity * h.avgCost;
      const totalPnl = q ? marketValue - costBasis : 0;
      const totalPnlPct = costBasis > 0 && q ? (totalPnl / costBasis) * 100 : 0;
      const dayPnl = q ? h.quantity * q.change : 0;
      const marketValueUsd = q ? normalizeToUsd(marketValue, currency, fxRates) : null;
      const costBasisUsd = normalizeToUsd(costBasis, currency, fxRates);
      const dayPnlUsd = q ? normalizeToUsd(dayPnl, currency, fxRates) : null;
      return {
        holding: h,
        quote: q ?? null,
        currency,
        price,
        marketValue,
        costBasis,
        totalPnl,
        totalPnlPct,
        dayPnl,
        marketValueUsd,
        costBasisUsd,
        dayPnlUsd,
      };
    });

    const totalValueUsd = list.reduce((sum, r) => sum + (r.marketValueUsd ?? 0), 0);
    const totalCostUsd = list.reduce((sum, r) => sum + (r.costBasisUsd ?? 0), 0);
    const totalDayUsd = list.reduce((sum, r) => sum + (r.dayPnlUsd ?? 0), 0);
    const missingFx = list.some((r) => r.quote && r.marketValueUsd === null);

    list.sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case 'symbol':
          cmp = a.holding.symbol.localeCompare(b.holding.symbol);
          break;
        case 'price':
          cmp = a.price - b.price;
          break;
        case 'changePercent':
          cmp = (a.quote?.changePercent ?? 0) - (b.quote?.changePercent ?? 0);
          break;
        case 'marketValue':
          cmp = (a.marketValueUsd ?? a.marketValue) - (b.marketValueUsd ?? b.marketValue);
          break;
        case 'totalPnl':
          cmp = a.totalPnl - b.totalPnl;
          break;
        case 'totalPnlPct':
          cmp = a.totalPnlPct - b.totalPnlPct;
          break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    const allocation = list
      .filter((r) => (r.marketValueUsd ?? 0) > 0)
      .map((r, idx) => ({
        name: r.holding.symbol,
        value: r.marketValueUsd ?? 0,
        weight: totalValueUsd > 0 ? ((r.marketValueUsd ?? 0) / totalValueUsd) * 100 : 0,
        color: SLICE_COLORS[idx % SLICE_COLORS.length],
      }));

    return { list, totalValueUsd, totalCostUsd, totalDayUsd, missingFx, allocation };
  }, [holdings, quotes, fxRates, sortField, sortDir]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortField(field);
      setSortDir(field === 'symbol' ? 'asc' : 'desc');
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return null;
    return sortDir === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />;
  };

  const totalPnlUsd = rowsData.totalValueUsd - rowsData.totalCostUsd;
  const totalPnlPct = rowsData.totalCostUsd > 0 ? (totalPnlUsd / rowsData.totalCostUsd) * 100 : 0;

  if (rowsData.list.length === 0) {
    return (
      <div className="glass-drop rounded-3xl p-10 sm:p-14 text-center flex flex-col items-center gap-4">
        <h2 className="text-xl font-semibold text-[var(--ink-primary)]">No holdings tracked yet</h2>
        <p className="text-sm text-[var(--ink-muted)] max-w-md">
          Record share quantities and average buy prices for any stock in your watchlists to monitor real-time market value, cost basis, allocation, and P&amp;L.
        </p>
        <button
          type="button"
          onClick={onOpenSearch}
          className="mt-1 min-h-[44px] px-5 rounded-xl bg-[var(--accent)] text-white text-sm font-medium inline-flex items-center gap-2 hover:bg-[var(--accent-hover)] transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add a Stock
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 sm:gap-6 min-w-0">
      {/* Portfolio KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="glass-drop rounded-3xl p-5 min-w-0">
          <div className="text-xs font-medium text-[var(--ink-muted)]">Total Value (USD)</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-[var(--ink-primary)] truncate">
            {formatMoney(rowsData.totalValueUsd, 'USD')}
          </div>
          {rowsData.missingFx && (
            <div className="mt-1 text-[11px] text-[var(--neutral-sig)]">Some FX pairs pending</div>
          )}
        </div>
        <div className="glass-drop rounded-3xl p-5 min-w-0">
          <div className="text-xs font-medium text-[var(--ink-muted)]">Cost Basis (USD)</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-[var(--ink-primary)] truncate">
            {formatMoney(rowsData.totalCostUsd, 'USD')}
          </div>
          <div className="mt-1 text-xs text-[var(--ink-muted)]">{rowsData.list.length} active positions</div>
        </div>
        <div className="glass-drop rounded-3xl p-5 min-w-0">
          <div className="text-xs font-medium text-[var(--ink-muted)]">Day&apos;s P&amp;L (USD)</div>
          <div
            className={`mt-2 font-mono tabular-nums text-2xl font-semibold truncate ${
              rowsData.totalDayUsd >= 0 ? 'text-[var(--gain)]' : 'text-[var(--loss)]'
            }`}
          >
            {formatSignedMoney(rowsData.totalDayUsd, 'USD')}
          </div>
        </div>
        <div className="glass-drop rounded-3xl p-5 min-w-0">
          <div className="text-xs font-medium text-[var(--ink-muted)]">Unrealized P&amp;L (USD)</div>
          <div
            className={`mt-2 font-mono tabular-nums text-2xl font-semibold truncate ${
              totalPnlUsd >= 0 ? 'text-[var(--gain)]' : 'text-[var(--loss)]'
            }`}
          >
            {formatSignedMoney(totalPnlUsd, 'USD')}
          </div>
          <div
            className={`mt-1 font-mono tabular-nums text-xs ${
              totalPnlUsd >= 0 ? 'text-[var(--gain)]' : 'text-[var(--loss)]'
            }`}
          >
            {formatSignedPercent(totalPnlPct)} return
          </div>
        </div>
      </div>

      {/* Allocation & Holdings Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch min-w-0">
        {/* Allocation Panel */}
        <section className="lg:col-span-4 glass-drop rounded-3xl p-5 sm:p-6 flex flex-col gap-4 min-w-0">
          <h3 className="text-base font-semibold text-[var(--ink-primary)]">Portfolio Allocation</h3>
          <div className="h-[220px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={rowsData.allocation}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={56}
                  outerRadius={84}
                  paddingAngle={2}
                  stroke={isDark ? 'rgba(7,17,30,0.6)' : 'rgba(255,255,255,0.85)'}
                  strokeWidth={2}
                >
                  {rowsData.allocation.map((slice) => (
                    <Cell key={slice.name} fill={slice.color} />
                  ))}
                </Pie>
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const s = payload[0].payload;
                    return (
                      <div className="glass-drop-strong rounded-xl px-3 py-2 text-xs font-mono tabular-nums">
                        <div className="font-semibold text-[var(--ink-primary)]">{s.name}</div>
                        <div className="text-[var(--ink-secondary)]">
                          {formatMoney(s.value, 'USD')} ({s.weight.toFixed(1)}%)
                        </div>
                      </div>
                    );
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="flex flex-col divide-y divide-[var(--glass-divider)]">
            {rowsData.allocation.map((slice) => (
              <li key={slice.name} className="py-2 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: slice.color }}
                    aria-hidden="true"
                  />
                  <span className="font-mono font-medium text-[var(--ink-primary)] truncate">{slice.name}</span>
                </div>
                <span className="font-mono tabular-nums text-[var(--ink-secondary)] shrink-0">
                  {slice.weight.toFixed(1)}%
                </span>
              </li>
            ))}
          </ul>
        </section>

        {/* Holdings Table (Desktop) & Stacked Cards (Mobile) */}
        <section className="lg:col-span-8 glass-drop rounded-3xl p-5 sm:p-6 flex flex-col gap-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-semibold text-[var(--ink-primary)]">Holdings Ledger</h3>
            <span className="text-xs text-[var(--ink-muted)]">Native currency shown per equity</span>
          </div>

          {/* Mobile cards */}
          <div className="flex flex-col divide-y divide-[var(--glass-divider)] md:hidden">
            {rowsData.list.map((r) => (
              <div key={r.holding.symbol} className="py-4 first:pt-1 last:pb-1 flex flex-col gap-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono text-sm font-semibold text-[var(--ink-primary)]">
                      {r.holding.symbol}
                    </div>
                    <div className="text-xs text-[var(--ink-muted)] truncate">
                      {r.holding.quantity} sh · Avg {formatMoney(r.holding.avgCost, r.currency)}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono tabular-nums text-sm font-semibold text-[var(--ink-primary)]">
                      {r.quote ? formatMoney(r.marketValue, r.currency) : '—'}
                    </div>
                    <div
                      className={`font-mono tabular-nums text-xs font-medium ${
                        r.totalPnl >= 0 ? 'text-[var(--gain)]' : 'text-[var(--loss)]'
                      }`}
                    >
                      {r.quote ? `${formatSignedMoney(r.totalPnl, r.currency)} (${formatSignedPercent(r.totalPnlPct)})` : '—'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenPredictive(r.holding.symbol)}
                    className="min-h-[38px] px-3 rounded-xl glass-control text-xs font-medium text-[var(--ink-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <LineChart className="w-3.5 h-3.5" />
                    Outlook
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditHolding(r.holding.symbol)}
                    className="min-h-[38px] px-3 rounded-xl glass-control text-xs font-medium text-[var(--ink-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveHolding(r.holding.symbol)}
                    aria-label={`Remove ${r.holding.symbol}`}
                    className="min-h-[38px] min-w-[38px] rounded-xl glass-control text-[var(--loss)] flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop / Tablet Table */}
          <div className="hidden md:block overflow-x-auto soft-scroll -mx-2 px-2">
            <table className="w-full text-sm border-collapse min-w-[660px]">
              <thead>
                <tr className="glass-divider-b text-xs font-medium text-[var(--ink-muted)]">
                  <th className="py-2.5 pr-3 text-left">
                    <button type="button" onClick={() => toggleSort('symbol')} className="inline-flex items-center gap-1 hover:text-[var(--ink-primary)] cursor-pointer">
                      Symbol {renderSortIcon('symbol')}
                    </button>
                  </th>
                  <th className="py-2.5 px-2 text-right">Shares</th>
                  <th className="py-2.5 px-2 text-right">Avg Cost</th>
                  <th className="py-2.5 px-2 text-right">
                    <button type="button" onClick={() => toggleSort('price')} className="inline-flex items-center gap-1 hover:text-[var(--ink-primary)] cursor-pointer">
                      Price {renderSortIcon('price')}
                    </button>
                  </th>
                  <th className="py-2.5 px-2 text-right">
                    <button type="button" onClick={() => toggleSort('marketValue')} className="inline-flex items-center gap-1 hover:text-[var(--ink-primary)] cursor-pointer">
                      Value {renderSortIcon('marketValue')}
                    </button>
                  </th>
                  <th className="py-2.5 px-2 text-right">
                    <button type="button" onClick={() => toggleSort('totalPnl')} className="inline-flex items-center gap-1 hover:text-[var(--ink-primary)] cursor-pointer">
                      Total P&amp;L {renderSortIcon('totalPnl')}
                    </button>
                  </th>
                  <th className="py-2.5 pl-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--glass-divider)]">
                {rowsData.list.map((r) => (
                  <tr key={r.holding.symbol} className="hover:bg-white/30 dark:hover:bg-white/5 transition-colors">
                    <td className="py-3 pr-3">
                      <div className="font-mono font-semibold text-[var(--ink-primary)]">{r.holding.symbol}</div>
                      <div className="text-xs text-[var(--ink-muted)] truncate max-w-[160px]">
                        {r.quote?.shortName ?? r.currency}
                      </div>
                    </td>
                    <td className="py-3 px-2 text-right font-mono tabular-nums text-[var(--ink-secondary)]">
                      {r.holding.quantity}
                    </td>
                    <td className="py-3 px-2 text-right font-mono tabular-nums text-[var(--ink-secondary)]">
                      {formatMoney(r.holding.avgCost, r.currency)}
                    </td>
                    <td className="py-3 px-2 text-right font-mono tabular-nums text-[var(--ink-primary)]">
                      <div>{r.quote ? formatMoney(r.price, r.currency) : '—'}</div>
                      {r.quote && (
                        <div className={`text-[11px] ${r.quote.changePercent >= 0 ? 'text-[var(--gain)]' : 'text-[var(--loss)]'}`}>
                          {formatSignedPercent(r.quote.changePercent)}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-2 text-right font-mono tabular-nums font-medium text-[var(--ink-primary)]">
                      {r.quote ? formatMoney(r.marketValue, r.currency) : '—'}
                    </td>
                    <td className="py-3 px-2 text-right font-mono tabular-nums">
                      {r.quote ? (
                        <>
                          <div className={`font-semibold ${r.totalPnl >= 0 ? 'text-[var(--gain)]' : 'text-[var(--loss)]'}`}>
                            {formatSignedMoney(r.totalPnl, r.currency)}
                          </div>
                          <div className={`text-[11px] ${r.totalPnl >= 0 ? 'text-[var(--gain)]' : 'text-[var(--loss)]'}`}>
                            {formatSignedPercent(r.totalPnlPct)}
                          </div>
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 pl-2 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenPredictive(r.holding.symbol)}
                          title="Predictive Outlook"
                          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg hover:bg-white/50 dark:hover:bg-white/10 text-[var(--accent)] cursor-pointer"
                        >
                          <LineChart className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditHolding(r.holding.symbol)}
                          title="Edit position"
                          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg hover:bg-white/50 dark:hover:bg-white/10 text-[var(--ink-secondary)] cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveHolding(r.holding.symbol)}
                          title="Remove position"
                          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg hover:bg-rose-500/10 text-[var(--loss)] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
