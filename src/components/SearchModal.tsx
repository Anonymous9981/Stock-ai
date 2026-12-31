import { useEffect, useState } from 'react';
import { Check, Loader2, Plus, Search, X } from 'lucide-react';
import type { SearchResult, Watchlist } from '../types/stock.ts';

interface SearchModalProps {
  open: boolean;
  onClose: () => void;
  watchlists: Watchlist[];
  activeWatchlistId: string;
  onAddSymbols: (watchlistId: string, symbols: string[]) => void;
}

const QUICK_PICKS: Array<{ group: string; items: Array<{ symbol: string; name: string }> }> = [
  {
    group: 'US Markets',
    items: [
      { symbol: 'TSLA', name: 'Tesla' },
      { symbol: 'AMZN', name: 'Amazon' },
      { symbol: 'META', name: 'Meta Platforms' },
      { symbol: 'JPM', name: 'JPMorgan Chase' },
      { symbol: 'AMD', name: 'AMD' },
      { symbol: 'SPY', name: 'S&P 500 ETF' },
    ],
  },
  {
    group: 'Global Equities',
    items: [
      { symbol: 'RELIANCE.NS', name: 'Reliance Industries' },
      { symbol: 'TCS.NS', name: 'Tata Consultancy' },
      { symbol: 'SAP.DE', name: 'SAP SE' },
      { symbol: 'ASML.AS', name: 'ASML Holding' },
      { symbol: '7203.T', name: 'Toyota Motor' },
      { symbol: 'HSBA.L', name: 'HSBC Holdings' },
    ],
  },
];

export function SearchModal({
  open,
  onClose,
  watchlists,
  activeWatchlistId,
  onAddSymbols,
}: SearchModalProps) {
  const [query, setQuery] = useState('');
  const [bulkInput, setBulkInput] = useState('');
  const [targetListId, setTargetListId] = useState(activeWatchlistId);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'search' | 'bulk'>('search');

  useEffect(() => {
    if (open) {
      setTargetListId(activeWatchlistId);
      setError(null);
    }
  }, [open, activeWatchlistId]);

  useEffect(() => {
    if (!open || mode !== 'search') return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setSearching(false);
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      setError(null);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || 'Search failed');
        setResults(Array.isArray(data.results) ? data.results : []);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to search tickers right now.');
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [query, open, mode]);

  if (!open) return null;

  const targetList = watchlists.find((w) => w.id === targetListId) ?? watchlists[0];
  const existingSet = new Set(targetList?.symbols ?? []);

  const handleBulkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Array.from(
      new Set(
        bulkInput
          .split(/[\s,;]+/)
          .map((s) => s.trim().toUpperCase())
          .filter((s) => /^[A-Za-z0-9.\-^=]{1,20}$/.test(s))
      )
    );
    if (parsed.length === 0) {
      setError('Enter one or more valid tickers separated by commas (e.g., AAPL, TSLA, SAP.DE).');
      return;
    }
    onAddSymbols(targetList.id, parsed);
    setBulkInput('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/35 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Add stocks to watchlist"
    >
      <div
        className="glass-drop-strong w-full sm:max-w-xl rounded-t-3xl sm:rounded-3xl max-h-[88dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab bar */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <div className="w-10 h-1 rounded-full bg-slate-400/50" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 glass-divider-b shrink-0">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-[var(--ink-primary)] truncate">Add Stocks</h2>
            <p className="text-xs text-[var(--ink-muted)] truncate">
              Search US & global equities (use suffixes like .NS, .L, .DE, .T)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search dialog"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[var(--ink-secondary)] hover:bg-white/40 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Controls row */}
        <div className="px-5 pt-4 pb-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="glass-control rounded-xl p-1 flex items-center gap-1">
            <button
              type="button"
              onClick={() => { setMode('search'); setError(null); }}
              className={`min-h-[34px] px-3 text-xs font-medium rounded-lg whitespace-nowrap cursor-pointer transition-colors ${
                mode === 'search' ? 'bg-[var(--accent)] text-white' : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              Search Symbol
            </button>
            <button
              type="button"
              onClick={() => { setMode('bulk'); setError(null); }}
              className={`min-h-[34px] px-3 text-xs font-medium rounded-lg whitespace-nowrap cursor-pointer transition-colors ${
                mode === 'bulk' ? 'bg-[var(--accent)] text-white' : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              Bulk Add
            </button>
          </div>

          <label className="flex items-center gap-2 text-xs text-[var(--ink-muted)] min-w-0">
            <span className="whitespace-nowrap">List:</span>
            <select
              value={targetListId}
              onChange={(e) => setTargetListId(e.target.value)}
              className="glass-input rounded-lg px-2.5 min-h-[36px] text-xs font-medium text-[var(--ink-primary)] max-w-[160px]"
            >
              {watchlists.map((w) => (
                <option key={w.id} value={w.id} className="bg-white dark:bg-slate-900">
                  {w.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Body */}
        <div className="px-5 pb-6 overflow-y-auto soft-scroll flex-1 min-h-0">
          {mode === 'search' ? (
            <div className="flex flex-col gap-4">
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search company or ticker (e.g., Apple, NVDA, Infosys, SAP)..."
                  className="glass-input w-full rounded-xl pl-10 pr-10 min-h-[46px] text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
                />
                {searching && (
                  <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)] absolute right-3.5 top-1/2 -translate-y-1/2" />
                )}
              </div>

              {error && (
                <p className="text-xs text-[var(--loss)] px-1">{error}</p>
              )}

              {query.trim() ? (
                results.length > 0 ? (
                  <div className="flex flex-col divide-y divide-[var(--glass-divider)]">
                    {results.map((item) => {
                      const added = existingSet.has(item.symbol.toUpperCase());
                      return (
                        <div
                          key={`${item.symbol}-${item.exchange}`}
                          className="flex items-center justify-between gap-3 py-3 min-w-0"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono text-sm font-semibold text-[var(--ink-primary)] whitespace-nowrap">
                                {item.symbol}
                              </span>
                              <span className="text-xs text-[var(--ink-muted)] truncate">
                                {item.exchange} · {item.type}
                              </span>
                            </div>
                            <p className="text-xs text-[var(--ink-secondary)] truncate mt-0.5">{item.name}</p>
                          </div>
                          <button
                            type="button"
                            disabled={added}
                            onClick={() => onAddSymbols(targetList.id, [item.symbol])}
                            className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                              added
                                ? 'bg-emerald-500/12 text-[var(--gain)] cursor-default'
                                : 'bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]'
                            }`}
                          >
                            {added ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                            {added ? 'Added' : 'Add'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ) : !searching ? (
                  <p className="text-sm text-[var(--ink-muted)] text-center py-8">
                    No matching equities found for “{query.trim()}”. Try an exchange suffix like .NS, .L, or .DE.
                  </p>
                ) : null
              ) : (
                <div className="flex flex-col gap-5 pt-1">
                  {QUICK_PICKS.map((grp) => (
                    <div key={grp.group}>
                      <h3 className="text-xs font-semibold text-[var(--ink-muted)] mb-2.5">{grp.group}</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {grp.items.map((item) => {
                          const added = existingSet.has(item.symbol);
                          return (
                            <button
                              key={item.symbol}
                              type="button"
                              disabled={added}
                              onClick={() => onAddSymbols(targetList.id, [item.symbol])}
                              className={`flex items-center justify-between gap-2 px-3.5 py-2.5 min-h-[48px] rounded-xl text-left border transition-all cursor-pointer min-w-0 ${
                                added
                                  ? 'border-emerald-500/25 bg-emerald-500/8 opacity-80 cursor-default'
                                  : 'border-[var(--glass-divider)] bg-white/35 dark:bg-white/5 hover:bg-white/60 dark:hover:bg-white/10'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="font-mono text-xs font-semibold text-[var(--ink-primary)] truncate">
                                  {item.symbol}
                                </div>
                                <div className="text-xs text-[var(--ink-muted)] truncate">{item.name}</div>
                              </div>
                              {added ? (
                                <Check className="w-4 h-4 text-[var(--gain)] shrink-0" />
                              ) : (
                                <Plus className="w-4 h-4 text-[var(--accent)] shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleBulkSubmit} className="flex flex-col gap-4">
              <div>
                <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-2">
                  Paste multiple tickers (comma, space, or newline separated)
                </label>
                <textarea
                  value={bulkInput}
                  onChange={(e) => setBulkInput(e.target.value)}
                  rows={5}
                  placeholder="TSLA, GOOGL, JPM, RELIANCE.NS, SAP.DE, 7203.T"
                  className="glass-input w-full rounded-xl p-3.5 font-mono text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] resize-none"
                />
              </div>
              {error && <p className="text-xs text-[var(--loss)]">{error}</p>}
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] px-4 rounded-xl text-xs font-medium text-[var(--ink-secondary)] hover:bg-white/40 dark:hover:bg-white/10 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] px-5 rounded-xl bg-[var(--accent)] text-white text-xs font-medium hover:bg-[var(--accent-hover)] transition-colors cursor-pointer"
                >
                  Add Tickers
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
