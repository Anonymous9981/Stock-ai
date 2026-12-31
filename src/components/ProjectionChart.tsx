import { useMemo } from 'react';
import {
  Area,
  ComposedChart,
  CartesianGrid,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AIOutlook, ChartResponse } from '../types/stock.ts';
import { formatMoney } from '../lib/format.ts';

interface ProjectionChartProps {
  chart: ChartResponse;
  aiOutlook: AIOutlook | null;
  isDark: boolean;
}

export function ProjectionChart({ chart, aiOutlook, isDark }: ProjectionChartProps) {
  const { rows, domain } = useMemo(() => {
    const recent = chart.points.slice(-26);
    const items: Array<{
      label: string;
      actual?: number;
      projMid?: number;
      projUpper?: number;
      projLower?: number;
      bandRange?: [number, number];
    }> = recent.map((p) => ({
      label: p.date.slice(5),
      actual: p.close,
    }));

    if (recent.length > 0) {
      const lastPrice = recent[recent.length - 1].close;
      items[items.length - 1] = {
        ...items[items.length - 1],
        projMid: lastPrice,
        projUpper: lastPrice,
        projLower: lastPrice,
        bandRange: [lastPrice, lastPrice],
      };
    }

    for (const pr of chart.summary.projection) {
      items.push({
        label: pr.label,
        projMid: pr.mid,
        projUpper: pr.upper,
        projLower: pr.lower,
        bandRange: [pr.lower, pr.upper],
      });
    }

    const vals: number[] = [];
    items.forEach((it) => {
      if (typeof it.actual === 'number') vals.push(it.actual);
      if (typeof it.projUpper === 'number') vals.push(it.projUpper);
      if (typeof it.projLower === 'number') vals.push(it.projLower);
    });
    if (aiOutlook && aiOutlook.symbol === chart.symbol) {
      vals.push(aiOutlook.targets.bear, aiOutlook.targets.base, aiOutlook.targets.bull);
    }

    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const pad = (max - min || max * 0.04) * 0.1;
    return { rows: items, domain: [Math.max(0, min - pad), max + pad] as [number, number] };
  }, [chart, aiOutlook]);

  const gridColor = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(15,45,78,0.07)';
  const tickColor = isDark ? '#94a3b8' : '#52647c';
  const showAi = aiOutlook && aiOutlook.symbol === chart.symbol;

  return (
    <div className="h-[260px] sm:h-[300px] w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
          <XAxis
            dataKey="label"
            tick={{ fill: tickColor, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
            axisLine={false}
            tickLine={false}
            minTickGap={26}
          />
          <YAxis
            orientation="right"
            domain={domain}
            tick={{ fill: tickColor, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
            tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : Number(v).toFixed(v < 10 ? 2 : 0))}
            axisLine={false}
            tickLine={false}
            width={54}
          />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload || payload.length === 0) return null;
              const d = payload[0].payload;
              return (
                <div className="glass-drop-strong rounded-2xl px-3 py-2 text-xs font-mono tabular-nums">
                  <div className="text-[11px] text-[var(--ink-muted)] mb-1">Bar {d.label}</div>
                  {typeof d.actual === 'number' && (
                    <div className="text-[var(--ink-primary)]">Close: {formatMoney(d.actual, chart.currency)}</div>
                  )}
                  {typeof d.projMid === 'number' && (
                    <>
                      <div className="text-sky-600 dark:text-sky-400">Trend: {formatMoney(d.projMid, chart.currency)}</div>
                      {d.projLower !== d.projUpper && (
                        <div className="text-[var(--ink-muted)] text-[11px]">
                          Cone: {formatMoney(d.projLower, chart.currency)} – {formatMoney(d.projUpper, chart.currency)}
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            }}
          />
          <Area
            type="monotone"
            dataKey="bandRange"
            fill={isDark ? 'rgba(56,189,248,0.16)' : 'rgba(2,132,199,0.14)'}
            stroke="none"
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="actual"
            stroke={isDark ? '#f1f5f9' : '#0f172a'}
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="projMid"
            stroke={isDark ? '#38bdf8' : '#0284c7'}
            strokeWidth={2}
            strokeDasharray="5 4"
            dot={false}
            isAnimationActive={false}
          />
          {showAi && (
            <>
              <ReferenceLine
                y={aiOutlook.targets.bull}
                stroke={isDark ? '#34d399' : '#059669'}
                strokeDasharray="4 4"
                label={{ value: `Bull ${aiOutlook.targets.bull}`, position: 'insideTopRight', fill: isDark ? '#34d399' : '#059669', fontSize: 10 }}
              />
              <ReferenceLine
                y={aiOutlook.targets.base}
                stroke={isDark ? '#38bdf8' : '#0284c7'}
                strokeDasharray="2 3"
                label={{ value: `Base ${aiOutlook.targets.base}`, position: 'insideRight', fill: isDark ? '#38bdf8' : '#0284c7', fontSize: 10 }}
              />
              <ReferenceLine
                y={aiOutlook.targets.bear}
                stroke={isDark ? '#fb7185' : '#dc2626'}
                strokeDasharray="4 4"
                label={{ value: `Bear ${aiOutlook.targets.bear}`, position: 'insideBottomRight', fill: isDark ? '#fb7185' : '#dc2626', fontSize: 10 }}
              />
            </>
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
