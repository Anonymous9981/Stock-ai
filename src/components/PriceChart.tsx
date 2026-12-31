import { useMemo, useState } from 'react';
import {
  Area,
  Bar,
  ComposedChart,
  CartesianGrid,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, RefreshCw } from 'lucide-react';
import type { ChartRange, ChartResponse } from '../types/stock.ts';
import { formatDateAxis, formatMoney, formatVolume } from '../lib/format.ts';

interface PriceChartProps {
  chart: ChartResponse | null;
  loading: boolean;
  error: string | null;
  range: ChartRange;
  onRangeChange: (next: ChartRange) => void;
  onRetry: () => void;
  isDark: boolean;
}

const RANGES: ChartRange[] = ['1D', '5D', '1M', '3M', '6M', '1Y', '5Y'];

export function PriceChart({
  chart,
  loading,
  error,
  range,
  onRangeChange,
  onRetry,
  isDark,
}: PriceChartProps) {
  const [showSma20, setShowSma20] = useState(true);
  const [showSma50, setShowSma50] = useState(false);
  const [showBollinger, setShowBollinger] = useState(false);
  const [showVolume, setShowVolume] = useState(true);

  const chartMeta = useMemo(() => {
    if (!chart || chart.points.length === 0) {
      return { isPositive: true, domain: ['auto', 'auto'] as [number | 'auto', number | 'auto'], periodChange: 0, periodPct: 0, maxVol: 1 };
    }
    const first = chart.points[0].close;
    const last = chart.regularMarketPrice || chart.points[chart.points.length - 1].close;
    const refBase = range === '1D' && chart.previousClose > 0 ? chart.previousClose : first;
    const periodChange = last - refBase;
    const periodPct = refBase > 0 ? (periodChange / refBase) * 100 : 0;

    const vals: number[] = [];
    let maxVol = 1;
    for (const p of chart.points) {
      vals.push(p.low, p.high, p.close);
      if (showBollinger) {
        if (typeof p.bbLower === 'number') vals.push(p.bbLower);
        if (typeof p.bbUpper === 'number') vals.push(p.bbUpper);
      }
      if (p.volume > maxVol) maxVol = p.volume;
    }
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const pad = (max - min || max * 0.02) * 0.08;
    return {
      isPositive: periodChange >= 0,
      domain: [Math.max(0, min - pad), max + pad] as [number, number],
      periodChange,
      periodPct,
      maxVol,
    };
  }, [chart, range, showBollinger]);

  const strokeColor = chartMeta.isPositive ? (isDark ? '#34d399' : '#059669') : (isDark ? '#fb7185' : '#dc2626');
  const gridColor = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(15,45,78,0.07)';
  const tickColor = isDark ? '#94a3b8' : '#52647c';

  return (
    <div className="flex flex-col gap-4 min-w-0">
      {/* Timeframe & overlay controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="glass-control rounded-xl p-1 flex items-center gap-0.5 overflow-x-auto max-w-full soft-scroll">
          {RANGES.map((r) => {
            const active = range === r;
            return (
              <button
                key={r}
                type="button"
                onClick={() => onRangeChange(r)}
                className={`min-h-[34px] sm:min-h-[32px] px-2.5 sm:px-3 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  active
                    ? 'bg-[var(--accent)] text-white shadow-sm'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-white/40 dark:hover:bg-white/10'
                }`}
              >
                {r}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { label: 'SMA 20', active: showSma20, toggle: () => setShowSma20((v) => !v), color: '#0284c7' },
            { label: 'SMA 50', active: showSma50, toggle: () => setShowSma50((v) => !v), color: '#8b5cf6' },
            { label: 'Bollinger', active: showBollinger, toggle: () => setShowBollinger((v) => !v), color: '#0891b2' },
            { label: 'Volume', active: showVolume, toggle: () => setShowVolume((v) => !v), color: '#64748b' },
          ].map((ov) => (
            <button
              key={ov.label}
              type="button"
              onClick={ov.toggle}
              className={`min-h-[32px] px-2.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-all border cursor-pointer ${
                ov.active
                  ? 'bg-white/75 dark:bg-white/15 text-[var(--ink-primary)] border-[var(--accent)]/40 shadow-sm'
                  : 'bg-transparent text-[var(--ink-muted)] border-[var(--glass-divider)] hover:text-[var(--ink-primary)] hover:bg-white/30 dark:hover:bg-white/5'
              }`}
            >
              {ov.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Chart Viewport */}
      <div className="relative h-[280px] sm:h-[330px] lg:h-[360px] w-full min-w-0">
        {loading && !chart && (
          <div className="absolute inset-0 rounded-2xl bg-white/30 dark:bg-white/5 animate-pulse flex items-center justify-center">
            <span className="text-sm text-[var(--ink-muted)]">Loading market series…</span>
          </div>
        )}

        {error && !loading && (
          <div className="absolute inset-0 rounded-2xl glass-control flex flex-col items-center justify-center gap-3 p-6 text-center">
            <AlertCircle className="w-6 h-6 text-[var(--loss)]" />
            <p className="text-sm font-medium text-[var(--ink-primary)]">Could not load price history</p>
            <p className="text-xs text-[var(--ink-muted)] max-w-sm">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="mt-1 inline-flex items-center gap-2 min-h-[40px] px-4 rounded-xl bg-[var(--accent)] text-white text-xs font-medium hover:bg-[var(--accent-hover)] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry
            </button>
          </div>
        )}

        {chart && chart.points.length > 0 && !error && (
          <div className={`w-full h-full transition-opacity duration-200 ${loading ? 'opacity-55' : 'opacity-100'}`}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chart.points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="priceAreaFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={strokeColor} stopOpacity={0.28} />
                    <stop offset="92%" stopColor={strokeColor} stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
                <XAxis
                  dataKey="date"
                  tickFormatter={(val) => formatDateAxis(String(val), range)}
                  tick={{ fill: tickColor, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={34}
                />
                <YAxis
                  yAxisId="price"
                  orientation="right"
                  domain={chartMeta.domain}
                  tick={{ fill: tickColor, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                  tickFormatter={(val) => (val >= 1000 ? `${(val / 1000).toFixed(1)}k` : Number(val).toFixed(val < 10 ? 2 : 0))}
                  axisLine={false}
                  tickLine={false}
                  width={54}
                />
                {showVolume && (
                  <YAxis
                    yAxisId="volume"
                    orientation="left"
                    hide
                    domain={[0, chartMeta.maxVol * 4.2]}
                  />
                )}
                <Tooltip
                  cursor={{ stroke: isDark ? 'rgba(148,163,184,0.4)' : 'rgba(15,23,42,0.22)', strokeWidth: 1, strokeDasharray: '4 4' }}
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const p = payload[0].payload;
                    return (
                      <div className="glass-drop-strong rounded-2xl px-3.5 py-2.5 text-xs min-w-[175px]">
                        <div className="font-mono text-[11px] text-[var(--ink-muted)] mb-1.5">{p.date}</div>
                        <div className="flex items-center justify-between gap-4 font-mono tabular-nums font-semibold text-sm text-[var(--ink-primary)] mb-1">
                          <span>Close</span>
                          <span>{formatMoney(p.close, chart.currency)}</span>
                        </div>
                        <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px] font-mono tabular-nums text-[var(--ink-secondary)]">
                          <span>O: {formatMoney(p.open, chart.currency)}</span>
                          <span>H: {formatMoney(p.high, chart.currency)}</span>
                          <span>L: {formatMoney(p.low, chart.currency)}</span>
                          <span>V: {formatVolume(p.volume)}</span>
                        </div>
                        {(showSma20 && p.sma20 !== null) || (showSma50 && p.sma50 !== null) ? (
                          <div className="mt-1.5 pt-1.5 glass-divider-t flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] font-mono tabular-nums">
                            {showSma20 && p.sma20 !== null && (
                              <span className="text-sky-600 dark:text-sky-400">SMA20: {formatMoney(p.sma20, chart.currency)}</span>
                            )}
                            {showSma50 && p.sma50 !== null && (
                              <span className="text-violet-600 dark:text-violet-400">SMA50: {formatMoney(p.sma50, chart.currency)}</span>
                            )}
                          </div>
                        ) : null}
                      </div>
                    );
                  }}
                />
                {range === '1D' && chart.previousClose > 0 && (
                  <ReferenceLine
                    yAxisId="price"
                    y={chart.previousClose}
                    stroke={isDark ? 'rgba(148,163,184,0.45)' : 'rgba(100,116,139,0.45)'}
                    strokeDasharray="4 4"
                  />
                )}
                {showVolume && (
                  <Bar
                    yAxisId="volume"
                    dataKey="volume"
                    fill={isDark ? 'rgba(148,163,184,0.18)' : 'rgba(14,116,144,0.12)'}
                    radius={[2, 2, 0, 0]}
                    isAnimationActive={false}
                  />
                )}
                {showBollinger && (
                  <>
                    <Line
                      yAxisId="price"
                      type="monotone"
                      dataKey="bbUpper"
                      stroke={isDark ? 'rgba(34,211,238,0.5)' : 'rgba(8,145,178,0.5)'}
                      strokeWidth={1}
                      strokeDasharray="3 3"
                      dot={false}
                      isAnimationActive={false}
                    />
                    <Line
                      yAxisId="price"
                      type="monotone"
                      dataKey="bbLower"
                      stroke={isDark ? 'rgba(34,211,238,0.5)' : 'rgba(8,145,178,0.5)'}
                      strokeWidth={1}
                      strokeDasharray="3 3"
                      dot={false}
                      isAnimationActive={false}
                    />
                  </>
                )}
                <Area
                  yAxisId="price"
                  type="monotone"
                  dataKey="close"
                  stroke={strokeColor}
                  strokeWidth={2.2}
                  fill="url(#priceAreaFill)"
                  dot={false}
                  activeDot={{ r: 4.5, strokeWidth: 2, stroke: isDark ? '#0f172a' : '#ffffff', fill: strokeColor }}
                  isAnimationActive={false}
                />
                {showSma20 && (
                  <Line
                    yAxisId="price"
                    type="monotone"
                    dataKey="sma20"
                    stroke={isDark ? '#38bdf8' : '#0284c7'}
                    strokeWidth={1.5}
                    dot={false}
                    isAnimationActive={false}
                  />
                )}
                {showSma50 && (
                  <Line
                    yAxisId="price"
                    type="monotone"
                    dataKey="sma50"
                    stroke={isDark ? '#a78bfa' : '#7c3aed'}
                    strokeWidth={1.5}
                    dot={false}
                    isAnimationActive={false}
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}
