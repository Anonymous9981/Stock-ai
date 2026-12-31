import { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import type { Holding, MarketQuote } from '../types/stock.ts';
import { formatMoney, formatSignedMoney, formatSignedPercent } from '../lib/format.ts';

interface HoldingModalProps {
  open: boolean;
  symbol: string | null;
  quote: MarketQuote | null;
  existing: Holding | null;
  onClose: () => void;
  onSave: (holding: Holding) => void;
  onRemove: (symbol: string) => void;
}

export function HoldingModal({
  open,
  symbol,
  quote,
  existing,
  onClose,
  onSave,
  onRemove,
}: HoldingModalProps) {
  const [quantity, setQuantity] = useState('');
  const [avgCost, setAvgCost] = useState('');
  const [buyDate, setBuyDate] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !symbol) return;
    setQuantity(existing ? String(existing.quantity) : '');
    setAvgCost(existing ? String(existing.avgCost) : quote ? String(quote.price) : '');
    setBuyDate(existing?.buyDate ?? '');
    setNotes(existing?.notes ?? '');
    setError(null);
  }, [open, symbol, existing, quote]);

  if (!open || !symbol) return null;

  const currency = quote?.currency ?? 'USD';
  const qtyNum = Number(quantity);
  const costNum = Number(avgCost);
  const validPreview = Number.isFinite(qtyNum) && qtyNum > 0 && Number.isFinite(costNum) && costNum >= 0 && quote;
  const estValue = validPreview ? qtyNum * quote.price : 0;
  const estCost = validPreview ? qtyNum * costNum : 0;
  const estPnl = estValue - estCost;
  const estPnlPct = estCost > 0 ? (estPnl / estCost) * 100 : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setError('Enter a share quantity greater than 0.');
      return;
    }
    if (!Number.isFinite(costNum) || costNum < 0) {
      setError('Enter a valid non-negative average buy price.');
      return;
    }
    onSave({
      symbol,
      quantity: qtyNum,
      avgCost: costNum,
      buyDate: buyDate || undefined,
      notes: notes.trim() || undefined,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/35 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Edit position for ${symbol}`}
    >
      <div
        className="glass-drop-strong w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <div className="w-10 h-1 rounded-full bg-slate-400/50" />
        </div>

        <div className="flex items-center justify-between gap-4 px-5 py-4 glass-divider-b">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-[var(--ink-primary)] truncate">
              {existing ? 'Edit Position' : 'Track Holding'}
            </h2>
            <p className="text-xs text-[var(--ink-muted)] font-mono truncate">
              {symbol} · {quote ? `${formatMoney(quote.price, currency)} live` : currency}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close position editor"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[var(--ink-secondary)] hover:bg-white/40 dark:hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                Shares / Quantity
              </label>
              <input
                type="number"
                step="any"
                min="0"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="10"
                className="glass-input w-full rounded-xl px-3.5 min-h-[44px] font-mono tabular-nums text-sm text-[var(--ink-primary)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                Avg Buy ({currency})
              </label>
              <input
                type="number"
                step="any"
                min="0"
                required
                value={avgCost}
                onChange={(e) => setAvgCost(e.target.value)}
                placeholder="0.00"
                className="glass-input w-full rounded-xl px-3.5 min-h-[44px] font-mono tabular-nums text-sm text-[var(--ink-primary)]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
              Purchase Date (optional)
            </label>
            <input
              type="date"
              value={buyDate}
              onChange={(e) => setBuyDate(e.target.value)}
              className="glass-input w-full rounded-xl px-3.5 min-h-[44px] text-sm text-[var(--ink-primary)]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
              Note (optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Long-term core position"
              maxLength={80}
              className="glass-input w-full rounded-xl px-3.5 min-h-[44px] text-sm text-[var(--ink-primary)]"
            />
          </div>

          {validPreview && (
            <div className="glass-control rounded-2xl p-3.5 grid grid-cols-2 gap-3 text-xs">
              <div>
                <div className="text-[var(--ink-muted)] mb-0.5">Market Value</div>
                <div className="font-mono tabular-nums font-semibold text-sm text-[var(--ink-primary)]">
                  {formatMoney(estValue, currency)}
                </div>
              </div>
              <div>
                <div className="text-[var(--ink-muted)] mb-0.5">Unrealized P&L</div>
                <div
                  className={`font-mono tabular-nums font-semibold text-sm ${
                    estPnl >= 0 ? 'text-[var(--gain)]' : 'text-[var(--loss)]'
                  }`}
                >
                  {formatSignedMoney(estPnl, currency)}{' '}
                  <span className="text-xs font-normal">({formatSignedPercent(estPnlPct)})</span>
                </div>
              </div>
            </div>
          )}

          {error && <p className="text-xs text-[var(--loss)]">{error}</p>}

          <div className="flex items-center justify-between gap-3 pt-1">
            {existing ? (
              <button
                type="button"
                onClick={() => {
                  onRemove(symbol);
                  onClose();
                }}
                className="min-h-[42px] px-3.5 rounded-xl text-xs font-medium text-[var(--loss)] hover:bg-rose-500/10 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove
              </button>
            ) : (
              <div />
            )}
            <div className="flex items-center gap-2">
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
                Save Position
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
