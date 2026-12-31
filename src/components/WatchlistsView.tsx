import { useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Download,
  LineChart,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Holding, MarketQuote, Watchlist } from '../types/stock.ts';
import { formatMoney, formatSignedPercent, formatVolume } from '../lib/format.ts';
import { Sparkline } from './Sparkline.tsx';

interface WatchlistsViewProps {
  watchlists: Watchlist[];
  activeWatchlist: Watchlist;
  onSelectWatchlist: (id: string) => void;
  onCreateWatchlist: (name: string) => void;
  onRenameWatchlist: (id: string, name: string) => void;
  onDeleteWatchlist: (id: string) => void;
  onRemoveSymbol: (watchlistId: string, symbol: string) => void;
  quotes: Record<string, MarketQuote>;
  holdings: Record<string, Holding>;
  onOpenSearch: () => void;
  onEditHolding: (symbol: string) => void;
  onOpenPredictive: (symbol: string) => void;
  onExportJson: () => void;
  onImportJson: (text: string) => void;
  onResetDefaults: () => void;
}

type ListFilter = 'all' | 'gainers' | 'losers' | 'held';

export function WatchlistsView({
  watchlists,
  activeWatchlist,
  onSelectWatchlist,
  onCreateWatchlist,
  onRenameWatchlist,
  onDeleteWatchlist,
  onRemoveSymbol,
  quotes,
  holdings,
  onOpenSearch,
  onEditHolding,
  onOpenPredictive,
  onExportJson,
  onImportJson,
  onResetDefaults,
}: WatchlistsViewProps) {
  const [newListName, setNewListName] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState(activeWatchlist.name);
  const [filter, setFilter] = useState<ListFilter>('all');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const visibleSymbols = useMemo(() => {
    return activeWatchlist.symbols.filter((sym) => {
      const q = quotes[sym];
      if (filter === 'held') return Boolean(holdings[sym]);
      if (filter === 'gainers') return Boolean(q && q.changePercent > 0);
      if (filter === 'losers') return Boolean(q && q.changePercent < 0);
      return true;
    });
  }, [activeWatchlist.symbols, quotes, holdings, filter]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newListName.trim();
    if (!name) return;
    onCreateWatchlist(name);
    setNewListName('');
  };

  const handleRenameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = renameDraft.trim();
    if (!name) return;
    onRenameWatchlist(activeWatchlist.id, name);
    setRenaming(false);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onImportJson(reader.result);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="flex flex-col gap-5 sm:gap-6 min-w-0">
      {/* Watchlist Selector & Create Bar */}
      <section className="glass-drop rounded-3xl p-5 flex flex-col gap-4 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {watchlists.map((w) => {
              const active = w.id === activeWatchlist.id;
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => {
                    onSelectWatchlist(w.id);
                    setRenameDraft(w.name);
                    setRenaming(false);
                  }}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium whitespace-nowrap transition-all cursor-pointer ${
                    active
                      ? 'bg-[var(--accent)] text-white shadow-sm'
                      : 'glass-control text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {w.name} ({w.symbols.length})
                </button>
              );
            })}
          </div>

          <form onSubmit={handleCreate} className="flex items-center gap-2 w-full sm:w-auto">
            <input
              type="text"
              value={newListName}
              onChange={(e) => setNewListName(e.target.value)}
              placeholder="New list name..."
              maxLength={32}
              className="glass-input rounded-xl px-3 min-h-[38px] text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] flex-1 sm:w-40 min-w-0"
            />
            <button
              type="submit"
              disabled={!newListName.trim()}
              className="min-h-[38px] px-3.5 rounded-xl glass-control text-xs font-medium text-[var(--accent)] hover:bg-white/60 dark:hover:bg-white/10 disabled:opacity-50 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Create
            </button>
          </form>
        </div>

        <div className="glass-divider-t pt-4 flex flex-wrap items-center justify-between gap-3">
          {renaming ? (
            <form onSubmit={handleRenameSubmit} className="flex items-center gap-2">
              <input
                type="text"
                autoFocus
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                maxLength={32}
                className="glass-input rounded-xl px-3 min-h-[36px] text-xs text-[var(--ink-primary)]"
              />
              <button
                type="submit"
                className="min-h-[36px] px-3 rounded-xl bg-[var(--accent)] text-white text-xs font-medium cursor-pointer"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setRenaming(false)}
                className="min-h-[36px] px-2.5 rounded-xl text-xs text-[var(--ink-muted)] cursor-pointer"
              >
                Cancel
              </button>
            </form>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-lg font-semibold text-[var(--ink-primary)]">{activeWatchlist.name}</h2>
              <button
                type="button"
                onClick={() => {
                  setRenameDraft(activeWatchlist.name);
                  setRenaming(true);
                }}
                className="text-xs text-[var(--accent)] hover:underline cursor-pointer"
              >
                Rename
              </button>
              {watchlists.length > 1 && (
                <button
                  type="button"
                  onClick={() => onDeleteWatchlist(activeWatchlist.id)}
                  className="text-xs text-[var(--loss)] hover:underline cursor-pointer"
                >
                  Delete list
                </button>
              )}
            </div>
          )}

          <div className="glass-control rounded-xl p-1 flex items-center gap-0.5 overflow-x-auto max-w-full">
            {(
              [
                ['all', 'All'],
                ['gainers', 'Gainers'],
                ['losers', 'Losers'],
                ['held', 'Held'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setFilter(val)}
                className={`min-h-[32px] px-3 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  filter === val ? 'bg-white/80 dark:bg-white/15 text-[var(--ink-primary)] shadow-sm' : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Symbols Table / Mobile Stack */}
      <section className="glass-drop rounded-3xl p-5 sm:p-6 min-w-0">
        {visibleSymbols.length === 0 ? (
          <div className="py-12 text-center flex flex-col items-center gap-3">
            <p className="text-sm text-[var(--ink-muted)]">
              {activeWatchlist.symbols.length === 0
                ? 'No tickers in this watchlist yet.'
                : 'No stocks match the selected filter.'}
            </p>
            <button
              type="button"
              onClick={onOpenSearch}
              className="min-h-[42px] px-5 rounded-xl bg-[var(--accent)] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Stocks
            </button>
          </div>
        ) : (
          <>
            {/* Mobile cards */}
            <div className="flex flex-col divide-y divide-[var(--glass-divider)] md:hidden">
              {visibleSymbols.map((sym) => {
                const q = quotes[sym];
                const up = (q?.changePercent ?? 0) >= 0;
                const held = holdings[sym];
                return (
                  <div key={sym} className="py-4 first:pt-0 last:pb-0 flex flex-col gap-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono text-sm font-semibold text-[var(--ink-primary)]">{sym}</div>
                        <div className="text-xs text-[var(--ink-muted)] truncate">
                          {q ? `${q.shortName} · ${q.exchange}` : 'Loading quote…'}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono tabular-nums text-sm font-semibold text-[var(--ink-primary)]">
                          {q ? formatMoney(q.price, q.currency) : '—'}
                        </div>
                        <div className={`font-mono tabular-nums text-xs ${!q ? 'text-[var(--ink-muted)]' : up ? 'text-[var(--gain)]' : 'text-[var(--loss)]'}`}>
                          {q ? formatSignedPercent(q.changePercent) : '—'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => onEditHolding(sym)}
                        className="min-h-[38px] px-3 rounded-xl glass-control text-xs font-medium text-[var(--ink-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Briefcase className="w-3.5 h-3.5" />
                        {held ? `${held.quantity} sh` : 'Track'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenPredictive(sym)}
                        className="min-h-[38px] px-3 rounded-xl glass-control text-xs font-medium text-[var(--accent)] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <LineChart className="w-3.5 h-3.5" />
                        Outlook
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveSymbol(activeWatchlist.id, sym)}
                        aria-label={`Remove ${sym}`}
                        className="min-h-[38px] min-w-[38px] rounded-xl glass-control text-[var(--loss)] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto soft-scroll">
              <table className="w-full text-sm border-collapse min-w-[680px]">
                <thead>
                  <tr className="glass-divider-b text-xs font-medium text-[var(--ink-muted)]">
                    <th className="py-2.5 pr-3 text-left">Ticker</th>
                    <th className="py-2.5 px-2 text-center">5D Trend</th>
                    <th className="py-2.5 px-2 text-right">Price</th>
                    <th className="py-2.5 px-2 text-right">Day %</th>
                    <th className="py-2.5 px-2 text-right">Volume</th>
                    <th className="py-2.5 px-2 text-right">Holding</th>
                    <th className="py-2.5 pl-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--glass-divider)]">
                  {visibleSymbols.map((sym) => {
                    const q = quotes[sym];
                    const up = (q?.changePercent ?? 0) >= 0;
                    const held = holdings[sym];
                    return (
                      <tr key={sym} className="hover:bg-white/30 dark:hover:bg-white/5 transition-colors">
                        <td className="py-3 pr-3">
                          <div className="font-mono font-semibold text-[var(--ink-primary)]">{sym}</div>
                          <div className="text-xs text-[var(--ink-muted)] truncate max-w-[200px]">
                            {q ? `${q.shortName} · ${q.exchange}` : 'Loading…'}
                          </div>
                        </td>
                        <td className="py-3 px-2">
                          <div className="flex justify-center">
                            <Sparkline data={q?.sparkline ?? []} positive={up} width={78} height={26} />
                          </div>
                        </td>
                        <td className="py-3 px-2 text-right font-mono tabular-nums font-medium text-[var(--ink-primary)]">
                          {q ? formatMoney(q.price, q.currency) : '—'}
                        </td>
                        <td className={`py-3 px-2 text-right font-mono tabular-nums font-medium ${!q ? 'text-[var(--ink-muted)]' : up ? 'text-[var(--gain)]' : 'text-[var(--loss)]'}`}>
                          {q ? formatSignedPercent(q.changePercent) : '—'}
                        </td>
                        <td className="py-3 px-2 text-right font-mono tabular-nums text-xs text-[var(--ink-secondary)]">
                          {q ? formatVolume(q.volume) : '—'}
                        </td>
                        <td className="py-3 px-2 text-right font-mono tabular-nums text-xs text-[var(--ink-secondary)]">
                          {held ? `${held.quantity} sh` : '—'}
                        </td>
                        <td className="py-3 pl-2 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onEditHolding(sym)}
                              className="min-h-[34px] px-2.5 rounded-lg text-xs font-medium text-[var(--ink-secondary)] hover:bg-white/50 dark:hover:bg-white/10 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Briefcase className="w-3.5 h-3.5" />
                              {held ? 'Edit' : 'Track'}
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenPredictive(sym)}
                              className="min-h-[34px] px-2.5 rounded-lg text-xs font-medium text-[var(--accent)] hover:bg-sky-500/10 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <LineChart className="w-3.5 h-3.5" />
                              Outlook
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveSymbol(activeWatchlist.id, sym)}
                              aria-label={`Remove ${sym}`}
                              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[var(--loss)] hover:bg-rose-500/10 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Local Data Backup & Restore */}
      <section className="glass-drop rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-[var(--ink-primary)]">Local Backup &amp; Portability</h3>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            All lists and positions stay in your browser. Export JSON anytime to transfer across devices.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input ref={fileRef} type="file" accept=".json,application/json" onChange={handleFileChange} className="hidden" />
          <button
            type="button"
            onClick={onExportJson}
            className="min-h-[40px] px-3.5 rounded-xl glass-control text-xs font-medium text-[var(--ink-primary)] hover:bg-white/60 dark:hover:bg-white/10 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="min-h-[40px] px-3.5 rounded-xl glass-control text-xs font-medium text-[var(--ink-primary)] hover:bg-white/60 dark:hover:bg-white/10 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Import JSON
          </button>
          <button
            type="button"
            onClick={onResetDefaults}
            className="min-h-[40px] px-3.5 rounded-xl glass-control text-xs font-medium text-[var(--loss)] hover:bg-rose-500/10 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>
        </div>
      </section>
    </div>
  );
}
