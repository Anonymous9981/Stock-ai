import { useState } from 'react';
import { AlertCircle, ArrowDownRight, ArrowUpRight, Compass, Loader2, RefreshCw, Sparkles } from 'lucide-react';
import type { AIOutlook, ChartResponse, MarketQuote, SignalBias } from '../types/stock.ts';
import { formatMoney, formatSignedPercent } from '../lib/format.ts';
import { ProjectionChart } from './ProjectionChart.tsx';

interface PredictiveViewProps {
  allSymbols: string[];
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  quotes: Record<string, MarketQuote>;
  chart: ChartResponse | null;
  chartLoading: boolean;
  isDark: boolean;
  aiCache: Record<string, AIOutlook>;
  onSaveAiOutlook: (key: string, outlook: AIOutlook) => void;
}

function biasTextClass(bias: SignalBias): string {
  if (bias === 'Bullish') return 'text-[var(--gain)]';
  if (bias === 'Bearish') return 'text-[var(--loss)]';
  return 'text-[var(--neutral-sig)]';
}

export function PredictiveView({
  allSymbols,
  selectedSymbol,
  onSelectSymbol,
  quotes,
  chart,
  chartLoading,
  isDark,
  aiCache,
  onSaveAiOutlook,
}: PredictiveViewProps) {
  const [horizon, setHorizon] = useState<'1-3 Months' | '6-12 Months'>('1-3 Months');
  const [analyzing, setAnalyzing] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const cacheKey = `${selectedSymbol}:${horizon}`;
  const outlook = aiCache[cacheKey] ?? null;
  const currency = chart?.currency ?? quotes[selectedSymbol]?.currency ?? 'USD';
  const currentPrice = chart?.regularMarketPrice ?? quotes[selectedSymbol]?.price ?? 0;

  const handleGenerate = async () => {
    setAnalyzing(true);
    setAiError(null);
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol: selectedSymbol, horizon }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not generate AI price outlook.');
      }
      if (data?.outlook) {
        onSaveAiOutlook(cacheKey, data.outlook);
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to reach AI outlook service.');
    } finally {
      setAnalyzing(false);
    }
  };

  const summary = chart?.summary ?? null;

  return (
    <div className="flex flex-col gap-5 sm:gap-6 min-w-0">
      {/* Control Toolbar */}
      <section className="glass-drop rounded-3xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <label className="flex items-center gap-2 text-xs font-medium text-[var(--ink-muted)]">
            <span className="whitespace-nowrap">Equity:</span>
            <select
              value={selectedSymbol}
              onChange={(e) => {
                setAiError(null);
                onSelectSymbol(e.target.value);
              }}
              className="glass-input rounded-xl px-3 min-h-[40px] font-mono text-sm font-semibold text-[var(--ink-primary)] min-w-[130px]"
            >
              {allSymbols.map((sym) => (
                <option key={sym} value={sym} className="bg-white dark:bg-slate-900">
                  {sym}
                </option>
              ))}
            </select>
          </label>

          <div className="glass-control rounded-xl p-1 flex items-center gap-0.5">
            {(['1-3 Months', '6-12 Months'] as const).map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => {
                  setAiError(null);
                  setHorizon(h);
                }}
                className={`min-h-[34px] px-3 text-xs font-medium rounded-lg whitespace-nowrap cursor-pointer transition-colors ${
                  horizon === h ? 'bg-[var(--accent)] text-white' : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {h}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={analyzing}
          className="min-h-[44px] px-5 rounded-xl bg-[var(--accent)] text-white text-sm font-medium hover:bg-[var(--accent-hover)] disabled:opacity-65 inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
        >
          {analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          {analyzing ? 'Generating Outlook…' : outlook ? 'Refresh AI Outlook' : 'Generate AI Outlook'}
        </button>
      </section>

      {/* Top Quantitative KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="glass-drop rounded-3xl p-5 min-w-0">
          <div className="text-xs text-[var(--ink-muted)]">Quantitative Bias</div>
          <div className={`mt-2 text-2xl font-bold truncate ${summary ? biasTextClass(summary.overallBias) : 'text-[var(--ink-primary)]'}`}>
            {summary ? summary.overallBias : '—'}
          </div>
          <div className="mt-1 text-xs text-[var(--ink-muted)] font-mono tabular-nums truncate">
            {summary ? `${summary.bullishCount}B · ${summary.neutralCount}N · ${summary.bearishCount}S` : 'Computing…'}
          </div>
        </div>

        <div className="glass-drop rounded-3xl p-5 min-w-0">
          <div className="text-xs text-[var(--ink-muted)]">RSI (14)</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-[var(--ink-primary)] truncate">
            {summary?.rsi14 !== null && summary?.rsi14 !== undefined ? summary.rsi14.toFixed(1) : '—'}
          </div>
          <div className="mt-1 text-xs text-[var(--ink-muted)] truncate">
            {summary?.rsi14 === null || summary?.rsi14 === undefined
              ? 'Needs ≥15 bars'
              : summary.rsi14 >= 70
                ? 'Overbought territory'
                : summary.rsi14 <= 30
                  ? 'Oversold territory'
                  : 'Balanced range'}
          </div>
        </div>

        <div className="glass-drop rounded-3xl p-5 min-w-0">
          <div className="text-xs text-[var(--ink-muted)]">Annualized Volatility</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-[var(--ink-primary)] truncate">
            {summary?.volatilityPct !== null && summary?.volatilityPct !== undefined
              ? `${summary.volatilityPct.toFixed(1)}%`
              : '—'}
          </div>
          <div className="mt-1 font-mono tabular-nums text-xs text-[var(--ink-muted)] truncate">
            ATR(14): {summary?.atr14 !== null && summary?.atr14 !== undefined ? formatMoney(summary.atr14, currency) : '—'}
          </div>
        </div>

        <div className="glass-drop rounded-3xl p-5 min-w-0">
          <div className="text-xs text-[var(--ink-muted)]">Regression Slope</div>
          <div
            className={`mt-2 font-mono tabular-nums text-2xl font-semibold truncate ${
              !summary
                ? 'text-[var(--ink-primary)]'
                : summary.trendSlopePctPerBar > 0
                  ? 'text-[var(--gain)]'
                  : summary.trendSlopePctPerBar < 0
                    ? 'text-[var(--loss)]'
                    : 'text-[var(--ink-primary)]'
            }`}
          >
            {summary ? `${summary.trendSlopePctPerBar >= 0 ? '+' : ''}${summary.trendSlopePctPerBar.toFixed(2)}%` : '—'}
          </div>
          <div className="mt-1 font-mono tabular-nums text-xs text-[var(--ink-muted)] truncate">
            per bar · R² {summary ? summary.trendRSquared.toFixed(2) : '—'}
          </div>
        </div>
      </div>

      {/* Regression Projection Cone */}
      <section className="glass-drop rounded-3xl p-5 sm:p-6 min-w-0">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-semibold text-[var(--ink-primary)]">
              Statistical Trend Projection · {selectedSymbol}
            </h3>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">
              Linear regression path with ±volatility cone{outlook ? ' and AI scenario targets overlaid' : ''}
            </p>
          </div>
          <span className="font-mono tabular-nums text-xs text-[var(--ink-secondary)]">
            Spot: {currentPrice > 0 ? formatMoney(currentPrice, currency) : '—'}
          </span>
        </div>

        {chart && !chartLoading ? (
          <ProjectionChart chart={chart} aiOutlook={outlook} isDark={isDark} />
        ) : (
          <div className="h-[260px] rounded-2xl bg-white/30 dark:bg-white/5 animate-pulse flex items-center justify-center text-sm text-[var(--ink-muted)]">
            Computing regression projection…
          </div>
        )}
      </section>

      {/* Two-column balanced technical signals + AI outlook */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch min-w-0">
        {/* Left: Technical Matrix & Pivot Levels */}
        <section className="lg:col-span-5 glass-drop rounded-3xl p-5 sm:p-6 flex flex-col gap-5 min-w-0">
          <div>
            <h3 className="text-base font-semibold text-[var(--ink-primary)]">Technical Signal Matrix</h3>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">Deterministic indicators computed from live OHLCV history</p>
          </div>

          {summary ? (
            <>
              <ul className="flex flex-col divide-y divide-[var(--glass-divider)]">
                {summary.signals.map((sig) => (
                  <li key={sig.name} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-[var(--ink-primary)]">{sig.name}</div>
                      <div className="text-xs text-[var(--ink-muted)] mt-0.5 leading-relaxed">{sig.detail}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono tabular-nums text-xs font-semibold text-[var(--ink-primary)]">
                        {sig.valueLabel}
                      </div>
                      <div className={`text-xs font-semibold mt-0.5 ${biasTextClass(sig.bias)}`}>
                        {sig.bias}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="glass-divider-t pt-4">
                <h4 className="text-xs font-semibold text-[var(--ink-muted)] mb-2.5">Pivot Support &amp; Resistance</h4>
                <div className="grid grid-cols-3 gap-2.5 text-center">
                  <div className="glass-control rounded-2xl p-2.5 min-w-0">
                    <div className="text-[11px] text-[var(--ink-muted)]">Support 1</div>
                    <div className="font-mono tabular-nums text-xs sm:text-sm font-semibold text-[var(--gain)] truncate">
                      {formatMoney(summary.support1, currency)}
                    </div>
                  </div>
                  <div className="glass-control rounded-2xl p-2.5 min-w-0">
                    <div className="text-[11px] text-[var(--ink-muted)]">Pivot</div>
                    <div className="font-mono tabular-nums text-xs sm:text-sm font-semibold text-[var(--ink-primary)] truncate">
                      {formatMoney(summary.pivot, currency)}
                    </div>
                  </div>
                  <div className="glass-control rounded-2xl p-2.5 min-w-0">
                    <div className="text-[11px] text-[var(--ink-muted)]">Resistance 1</div>
                    <div className="font-mono tabular-nums text-xs sm:text-sm font-semibold text-[var(--loss)] truncate">
                      {formatMoney(summary.resistance1, currency)}
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <p className="text-sm text-[var(--ink-muted)] py-8 text-center">Select a ticker with price history to compute indicators.</p>
          )}
        </section>

        {/* Right: AI Price Outlook */}
        <section className="lg:col-span-7 glass-drop rounded-3xl p-5 sm:p-6 flex flex-col gap-5 min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[var(--ink-primary)]">AI Price Outlook · {horizon}</h3>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                Grounded scenario targets synthesizing live price and computed technicals
              </p>
            </div>
            {outlook && (
              <div className="text-right text-xs text-[var(--ink-muted)]">
                <span className={`font-semibold ${biasTextClass(outlook.stance)}`}>{outlook.stance}</span>
                <span aria-hidden="true"> · </span>
                <span>{outlook.conviction} conviction</span>
              </div>
            )}
          </div>

          {analyzing && (
            <div className="flex-1 min-h-[260px] flex flex-col items-center justify-center gap-3 text-center py-8">
              <Loader2 className="w-7 h-7 animate-spin text-[var(--accent)]" />
              <p className="text-sm font-medium text-[var(--ink-primary)]">
                Synthesizing {selectedSymbol} technicals &amp; scenario targets…
              </p>
              <p className="text-xs text-[var(--ink-muted)]">Evaluating moving averages, volatility, and {horizon} risk factors</p>
            </div>
          )}

          {aiError && !analyzing && (
            <div className="glass-control rounded-2xl p-6 flex flex-col items-center justify-center gap-3 text-center">
              <AlertCircle className="w-6 h-6 text-[var(--loss)]" />
              <p className="text-sm font-medium text-[var(--ink-primary)]">AI Outlook unavailable</p>
              <p className="text-xs text-[var(--ink-muted)] max-w-md">{aiError}</p>
              <button
                type="button"
                onClick={handleGenerate}
                className="min-h-[40px] px-4 rounded-xl bg-[var(--accent)] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Try Again
              </button>
            </div>
          )}

          {!outlook && !analyzing && !aiError && (
            <div className="flex-1 min-h-[260px] flex flex-col items-center justify-center gap-3 text-center py-8">
              <Compass className="w-8 h-8 text-[var(--accent)] opacity-80" />
              <h4 className="text-sm font-semibold text-[var(--ink-primary)]">Generate a {horizon} scenario outlook</h4>
              <p className="text-xs text-[var(--ink-muted)] max-w-sm leading-relaxed">
                Uses live {selectedSymbol} market pricing and deterministic technical metrics to produce structured Bear, Base, and Bull targets alongside key drivers and risks.
              </p>
              <button
                type="button"
                onClick={handleGenerate}
                className="mt-1 min-h-[42px] px-5 rounded-xl bg-[var(--accent)] text-white text-xs font-medium hover:bg-[var(--accent-hover)] inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Generate AI Outlook
              </button>
            </div>
          )}

          {outlook && !analyzing && !aiError && (
            <div className="flex flex-col gap-5 min-w-0">
              {/* Scenario targets */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { label: 'Bear Case', value: outlook.targets.bear, tone: 'text-[var(--loss)]' },
                  { label: 'Base Case', value: outlook.targets.base, tone: 'text-[var(--accent)]' },
                  { label: 'Bull Case', value: outlook.targets.bull, tone: 'text-[var(--gain)]' },
                ].map((sc) => {
                  const diffPct = outlook.currentPrice > 0 ? ((sc.value - outlook.currentPrice) / outlook.currentPrice) * 100 : 0;
                  return (
                    <div key={sc.label} className="glass-control rounded-2xl p-3.5 min-w-0">
                      <div className="text-xs text-[var(--ink-muted)]">{sc.label}</div>
                      <div className={`mt-1 font-mono tabular-nums text-lg font-semibold truncate ${sc.tone}`}>
                        {formatMoney(sc.value, outlook.currency)}
                      </div>
                      <div className="mt-0.5 font-mono tabular-nums text-[11px] text-[var(--ink-secondary)] inline-flex items-center gap-0.5">
                        {diffPct >= 0 ? <ArrowUpRight className="w-3 h-3 text-[var(--gain)]" /> : <ArrowDownRight className="w-3 h-3 text-[var(--loss)]" />}
                        {formatSignedPercent(diffPct)} vs spot
                      </div>
                    </div>
                  );
                })}
              </div>

              <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">{outlook.summary}</p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 glass-divider-t pt-4">
                <div>
                  <h4 className="text-xs font-semibold text-[var(--gain)] mb-2">Key Catalysts</h4>
                  <ul className="flex flex-col gap-1.5 text-xs text-[var(--ink-secondary)] leading-relaxed">
                    {outlook.keyDrivers.map((d, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="text-[var(--gain)] mt-0.5 shrink-0">+</span>
                        <span>{d}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h4 className="text-xs font-semibold text-[var(--loss)] mb-2">Risk Factors</h4>
                  <ul className="flex flex-col gap-1.5 text-xs text-[var(--ink-secondary)] leading-relaxed">
                    {outlook.riskFactors.map((r, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="text-[var(--loss)] mt-0.5 shrink-0">−</span>
                        <span>{r}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="glass-divider-t pt-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
                <span>
                  Watch Support{' '}
                  <strong className="font-mono text-[var(--ink-primary)]">
                    {formatMoney(outlook.watchLevels.support, outlook.currency)}
                  </strong>
                  {' · '}
                  Resistance{' '}
                  <strong className="font-mono text-[var(--ink-primary)]">
                    {formatMoney(outlook.watchLevels.resistance, outlook.currency)}
                  </strong>
                </span>
                <span>Generated {new Date(outlook.generatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </div>

              <p className="text-[11px] text-[var(--ink-muted)] leading-relaxed">{outlook.disclaimer}</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
