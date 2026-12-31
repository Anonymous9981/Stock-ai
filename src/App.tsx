import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  LayoutDashboard,
  LineChart,
  ListChecks,
  Moon,
  Plus,
  RefreshCw,
  Sun,
} from 'lucide-react';
import type {
  AIOutlook,
  ActiveView,
  ChartRange,
  ChartResponse,
  Holding,
  MarketQuote,
  PersistedState,
} from './types/stock.ts';
import {
  createInitialState,
  loadPersistedState,
  parseImportedPortfolio,
  savePersistedState,
} from './lib/storage.ts';
import { formatTimeShort } from './lib/format.ts';
import { OverviewView } from './components/OverviewView.tsx';
import { PortfolioView } from './components/PortfolioView.tsx';
import { PredictiveView } from './components/PredictiveView.tsx';
import { WatchlistsView } from './components/WatchlistsView.tsx';
import { SearchModal } from './components/SearchModal.tsx';
import { HoldingModal } from './components/HoldingModal.tsx';
import { Toast } from './components/Toast.tsx';

const NAV_ITEMS: Array<{ id: ActiveView; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'portfolio', label: 'Portfolio', icon: Briefcase },
  { id: 'predictive', label: 'Predictive', icon: LineChart },
  { id: 'watchlists', label: 'Watchlists', icon: ListChecks },
];

export default function App() {
  const [state, setState] = useState<PersistedState>(() => loadPersistedState());
  const [activeView, setActiveView] = useState<ActiveView>('overview');
  const [quotes, setQuotes] = useState<Record<string, MarketQuote>>(() => state.cachedQuotes ?? {});
  const [quotesLoading, setQuotesLoading] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [quoteErrors, setQuoteErrors] = useState<Record<string, string>>({});
  const [fxRates, setFxRates] = useState<Record<string, number>>({ USD: 1 });

  const [chartRange, setChartRange] = useState<ChartRange>('3M');
  const [chartData, setChartData] = useState<ChartResponse | null>(null);
  const [chartLoading, setChartLoading] = useState(false);
  const [chartError, setChartError] = useState<string | null>(null);
  const chartCacheRef = useRef<Record<string, { data: ChartResponse; at: number }>>({});

  const [aiCache, setAiCache] = useState<Record<string, AIOutlook>>({});
  const [searchOpen, setSearchOpen] = useState(false);
  const [editingSymbol, setEditingSymbol] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2800);
  }, []);

  // Sync dark mode class with documentElement
  useEffect(() => {
    document.documentElement.classList.toggle('dark', state.theme === 'dark');
  }, [state.theme]);

  // Persist user state + light quote snapshot
  useEffect(() => {
    const toPersist: PersistedState = {
      ...state,
      cachedQuotes: quotes,
    };
    savePersistedState(toPersist);
  }, [state, quotes]);

  const activeWatchlist = useMemo(() => {
    return state.watchlists.find((w) => w.id === state.activeWatchlistId) ?? state.watchlists[0];
  }, [state.watchlists, state.activeWatchlistId]);

  const allSymbols = useMemo(() => {
    const set = new Set<string>();
    state.watchlists.forEach((w) => w.symbols.forEach((s) => set.add(s)));
    Object.keys(state.holdings).forEach((s) => set.add(s));
    return Array.from(set);
  }, [state.watchlists, state.holdings]);

  const fetchQuotes = useCallback(async (symbolsToFetch: string[], silent = false) => {
    if (symbolsToFetch.length === 0) return;
    if (!silent) setQuotesLoading(true);
    try {
      const res = await fetch(`/api/quotes/batch?symbols=${encodeURIComponent(symbolsToFetch.join(','))}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data?.quotes && typeof data.quotes === 'object') {
        setQuotes((prev) => ({ ...prev, ...data.quotes }));
        setLastSyncedAt(Date.now());
      }
      if (data?.errors && typeof data.errors === 'object') {
        setQuoteErrors(data.errors);
      }
    } catch {
      if (!silent) showToast('Could not refresh some market quotes.');
    } finally {
      if (!silent) setQuotesLoading(false);
    }
  }, [showToast]);

  // Initial + reactive quote fetching when symbol list changes
  const symbolsKey = useMemo(() => allSymbols.slice().sort().join(','), [allSymbols]);
  useEffect(() => {
    if (!symbolsKey) return;
    fetchQuotes(symbolsKey.split(','));
  }, [symbolsKey, fetchQuotes]);

  // Periodic visibility-aware polling every 60s
  useEffect(() => {
    if (!symbolsKey) return;
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchQuotes(symbolsKey.split(','), true);
      }
    }, 60_000);
    return () => clearInterval(id);
  }, [symbolsKey, fetchQuotes]);

  // Fetch FX pairs whenever non-USD currencies appear in quotes
  const currenciesKey = useMemo(() => {
    const currs = new Set<string>();
    Object.values(quotes).forEach((q) => {
      if (q.currency && q.currency !== 'USD') currs.add(q.currency.toUpperCase());
    });
    return Array.from(currs).sort().join(',');
  }, [quotes]);

  useEffect(() => {
    if (!currenciesKey) return;
    let cancelled = false;
    fetch(`/api/fx?currencies=${encodeURIComponent(currenciesKey)}`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled && data?.rates) {
          setFxRates((prev) => ({ ...prev, ...data.rates }));
        }
      })
      .catch(() => {
        // Keep existing FX rates
      });
    return () => {
      cancelled = true;
    };
  }, [currenciesKey]);

  const loadChart = useCallback(async (symbol: string, range: ChartRange, force = false) => {
    if (!symbol) return;
    const key = `${symbol}:${range}`;
    const cached = chartCacheRef.current[key];
    if (!force && cached && Date.now() - cached.at < 90_000) {
      setChartData(cached.data);
      setChartError(null);
      setChartLoading(false);
      return;
    }
    setChartLoading(true);
    setChartError(null);
    try {
      const res = await fetch(`/api/chart?symbol=${encodeURIComponent(symbol)}&range=${encodeURIComponent(range)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || `Chart unavailable for ${symbol}`);
      chartCacheRef.current[key] = { data, at: Date.now() };
      setChartData(data);
    } catch (err) {
      setChartError(err instanceof Error ? err.message : 'Unable to fetch historical prices.');
    } finally {
      setChartLoading(false);
    }
  }, []);

  useEffect(() => {
    loadChart(state.selectedSymbol, chartRange);
  }, [state.selectedSymbol, chartRange, loadChart]);

  // Ensure selectedSymbol stays valid
  useEffect(() => {
    if (allSymbols.length > 0 && !allSymbols.includes(state.selectedSymbol)) {
      setState((prev) => ({ ...prev, selectedSymbol: allSymbols[0] }));
    }
  }, [allSymbols, state.selectedSymbol]);

  const handleAddSymbols = (watchlistId: string, rawSymbols: string[]) => {
    const clean = rawSymbols.map((s) => s.trim().toUpperCase()).filter(Boolean);
    if (clean.length === 0) return;

    setState((prev) => {
      const nextLists = prev.watchlists.map((w) => {
        if (w.id !== watchlistId) return w;
        const merged = Array.from(new Set([...w.symbols, ...clean]));
        return { ...w, symbols: merged };
      });
      return {
        ...prev,
        watchlists: nextLists,
        activeWatchlistId: watchlistId,
        selectedSymbol: clean[0],
      };
    });

    fetchQuotes(clean);
    showToast(clean.length === 1 ? `Added ${clean[0]} to watchlist` : `Added ${clean.length} tickers`);
  };

  const handleRemoveSymbol = (watchlistId: string, symbol: string) => {
    setState((prev) => ({
      ...prev,
      watchlists: prev.watchlists.map((w) =>
        w.id === watchlistId ? { ...w, symbols: w.symbols.filter((s) => s !== symbol) } : w
      ),
    }));
    showToast(`Removed ${symbol} from list`);
  };

  const handleCreateWatchlist = (name: string) => {
    const id = `list-${Date.now()}`;
    setState((prev) => ({
      ...prev,
      watchlists: [...prev.watchlists, { id, name, symbols: [], createdAt: new Date().toISOString() }],
      activeWatchlistId: id,
    }));
    showToast(`Created "${name}"`);
  };

  const handleRenameWatchlist = (id: string, name: string) => {
    setState((prev) => ({
      ...prev,
      watchlists: prev.watchlists.map((w) => (w.id === id ? { ...w, name } : w)),
    }));
    showToast(`Renamed list to "${name}"`);
  };

  const handleDeleteWatchlist = (id: string) => {
    setState((prev) => {
      if (prev.watchlists.length <= 1) return prev;
      const next = prev.watchlists.filter((w) => w.id !== id);
      return {
        ...prev,
        watchlists: next,
        activeWatchlistId: prev.activeWatchlistId === id ? next[0].id : prev.activeWatchlistId,
      };
    });
    showToast('Watchlist deleted');
  };

  const handleSaveHolding = (holding: Holding) => {
    setState((prev) => ({
      ...prev,
      holdings: {
        ...prev.holdings,
        [holding.symbol]: holding,
      },
    }));
    showToast(`Saved ${holding.quantity} shares of ${holding.symbol}`);
  };

  const handleRemoveHolding = (symbol: string) => {
    setState((prev) => {
      const copy = { ...prev.holdings };
      delete copy[symbol];
      return { ...prev, holdings: copy };
    });
    showToast(`Removed ${symbol} holding`);
  };

  const handleExportJson = () => {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            watchlists: state.watchlists,
            holdings: state.holdings,
          },
          null,
          2
        ),
      ],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stock-portfolio-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported JSON backup');
  };

  const handleImportJson = (text: string) => {
    try {
      const imported = parseImportedPortfolio(text);
      setState((prev) => ({
        ...prev,
        watchlists: imported.watchlists,
        activeWatchlistId: imported.watchlists[0].id,
        holdings: imported.holdings,
        selectedSymbol: imported.watchlists[0].symbols[0] ?? prev.selectedSymbol,
      }));
      showToast('Imported portfolio backup');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid backup file');
    }
  };

  const handleResetDefaults = () => {
    const fresh = createInitialState();
    setState((prev) => ({
      ...fresh,
      theme: prev.theme,
    }));
    showToast('Restored default watchlists & sample holdings');
  };

  const handleOpenPredictive = (symbol: string) => {
    setState((prev) => ({ ...prev, selectedSymbol: symbol }));
    setActiveView('predictive');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const errorCount = Object.keys(quoteErrors).filter((s) => allSymbols.includes(s)).length;

  return (
    <div className="water-canvas min-h-dvh flex flex-col relative overflow-x-clip">
      {/* Decorative translucent water-caustic orbs in background */}
      <div className="caustic-orb fixed -top-24 -left-24 w-96 h-96 bg-sky-300/35 dark:bg-sky-600/18 z-0" aria-hidden="true" />
      <div className="caustic-orb fixed top-1/3 -right-28 w-[420px] h-[420px] bg-cyan-200/35 dark:bg-cyan-700/15 z-0" aria-hidden="true" />
      <div className="caustic-orb fixed -bottom-32 left-1/3 w-[480px] h-[480px] bg-teal-200/25 dark:bg-blue-800/16 z-0" aria-hidden="true" />

      {/* 3-Zone Top Bar Contract (Desktop & Compact Mobile) */}
      <header className="glass-header sticky top-0 z-40 h-[52px] md:h-[64px] shrink-0">
        <div className="max-w-[1380px] mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 md:gap-8">
          {/* Zone 1: Single-line Brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveView('overview')}
            className="font-display text-base sm:text-lg font-bold tracking-tight text-[var(--ink-primary)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Stock Portfolio
          </button>

          {/* Zone 2: 4 clean single-line text nav links (Desktop / Tablet) */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`py-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer relative ${
                    active
                      ? 'text-[var(--ink-primary)] font-semibold'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute left-0 right-0 -bottom-[2px] h-[2px] rounded-full bg-[var(--accent)]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="min-h-[38px] md:min-h-[40px] px-3.5 md:px-4 rounded-xl bg-[var(--accent)] text-white text-xs sm:text-sm font-medium hover:bg-[var(--accent-hover)] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Add Stock</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-7 pb-24 md:pb-12 min-w-0">
        {/* Clean workspace utility row */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5 sm:mb-6">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink-primary)] truncate">
              {activeView === 'overview' && 'Market Overview'}
              {activeView === 'portfolio' && 'Holdings & P&L'}
              {activeView === 'predictive' && 'Predictive Analysis'}
              {activeView === 'watchlists' && 'Watchlist Manager'}
            </h1>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5 truncate">
              Free public quotes · Updated {formatTimeShort(lastSyncedAt)}
              {errorCount > 0 ? ` · ${errorCount} ticker error${errorCount > 1 ? 's' : ''}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                fetchQuotes(allSymbols);
                loadChart(state.selectedSymbol, chartRange, true);
              }}
              disabled={quotesLoading}
              className="glass-control min-h-[40px] px-3.5 rounded-xl text-xs font-medium text-[var(--ink-primary)] hover:bg-white/60 dark:hover:bg-white/10 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${quotesLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => setState((prev) => ({ ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' }))}
              aria-label={`Switch to ${state.theme === 'dark' ? 'light' : 'dark'} theme`}
              className="glass-control min-h-[40px] min-w-[40px] px-2.5 rounded-xl text-[var(--ink-primary)] hover:bg-white/60 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
            >
              {state.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Active View */}
        {activeView === 'overview' && (
          <OverviewView
            watchlists={state.watchlists}
            activeWatchlist={activeWatchlist}
            onSelectWatchlist={(id) => setState((prev) => ({ ...prev, activeWatchlistId: id }))}
            quotes={quotes}
            quotesLoading={quotesLoading}
            holdings={state.holdings}
            fxRates={fxRates}
            selectedSymbol={state.selectedSymbol}
            onSelectSymbol={(sym) => setState((prev) => ({ ...prev, selectedSymbol: sym }))}
            chart={chartData}
            chartLoading={chartLoading}
            chartError={chartError}
            chartRange={chartRange}
            onRangeChange={setChartRange}
            onRetryChart={() => loadChart(state.selectedSymbol, chartRange, true)}
            onOpenSearch={() => setSearchOpen(true)}
            onEditHolding={(sym) => setEditingSymbol(sym)}
            onOpenPredictive={handleOpenPredictive}
            isDark={state.theme === 'dark'}
          />
        )}

        {activeView === 'portfolio' && (
          <PortfolioView
            holdings={state.holdings}
            quotes={quotes}
            fxRates={fxRates}
            onEditHolding={(sym) => setEditingSymbol(sym)}
            onRemoveHolding={handleRemoveHolding}
            onOpenSearch={() => setSearchOpen(true)}
            onOpenPredictive={handleOpenPredictive}
            isDark={state.theme === 'dark'}
          />
        )}

        {activeView === 'predictive' && (
          <PredictiveView
            allSymbols={allSymbols.length > 0 ? allSymbols : ['AAPL']}
            selectedSymbol={state.selectedSymbol}
            onSelectSymbol={(sym) => setState((prev) => ({ ...prev, selectedSymbol: sym }))}
            quotes={quotes}
            chart={chartData}
            chartLoading={chartLoading}
            isDark={state.theme === 'dark'}
            aiCache={aiCache}
            onSaveAiOutlook={(key, outlook) => setAiCache((prev) => ({ ...prev, [key]: outlook }))}
          />
        )}

        {activeView === 'watchlists' && (
          <WatchlistsView
            watchlists={state.watchlists}
            activeWatchlist={activeWatchlist}
            onSelectWatchlist={(id) => setState((prev) => ({ ...prev, activeWatchlistId: id }))}
            onCreateWatchlist={handleCreateWatchlist}
            onRenameWatchlist={handleRenameWatchlist}
            onDeleteWatchlist={handleDeleteWatchlist}
            onRemoveSymbol={handleRemoveSymbol}
            quotes={quotes}
            holdings={state.holdings}
            onOpenSearch={() => setSearchOpen(true)}
            onEditHolding={(sym) => setEditingSymbol(sym)}
            onOpenPredictive={handleOpenPredictive}
            onExportJson={handleExportJson}
            onImportJson={handleImportJson}
            onResetDefaults={handleResetDefaults}
          />
        )}

        <footer className="mt-10 pt-5 glass-divider-t flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
          <span>Stock Portfolio · Local browser storage</span>
          <span>Delayed public market data for informational use only — not financial advice.</span>
        </footer>
      </main>

      {/* Mobile Bottom Thumb-Zone Navigation (<= 64px height) */}
      <nav
        aria-label="Mobile navigation"
        className="glass-bottom-bar fixed bottom-0 left-0 right-0 z-40 md:hidden pb-safe"
      >
        <div className="grid grid-cols-4 h-[62px] items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveView(item.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  active ? 'text-[var(--accent)]' : 'text-[var(--ink-muted)]'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.25 : 1.75} />
                <span className="truncate max-w-full px-1">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Global Search / Bulk Add Modal */}
      <SearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        watchlists={state.watchlists}
        activeWatchlistId={activeWatchlist.id}
        onAddSymbols={handleAddSymbols}
      />

      {/* Add / Edit Holding Modal */}
      <HoldingModal
        open={Boolean(editingSymbol)}
        symbol={editingSymbol}
        quote={editingSymbol ? quotes[editingSymbol] ?? null : null}
        existing={editingSymbol ? state.holdings[editingSymbol] ?? null : null}
        onClose={() => setEditingSymbol(null)}
        onSave={handleSaveHolding}
        onRemove={handleRemoveHolding}
      />

      <Toast message={toast} />
    </div>
  );
}
