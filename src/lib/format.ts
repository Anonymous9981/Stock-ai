const CURRENCY_SYMBOL_MAP: Record<string, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  GBX: 'p',
  INR: '₹',
  JPY: '¥',
  HKD: 'HK$',
  CAD: 'C$',
  AUD: 'A$',
  CHF: 'CHF ',
  CNY: '¥',
  SGD: 'S$',
  KRW: '₩',
  SEK: 'kr',
  NOK: 'kr',
};

export function formatMoney(value: number | null | undefined, currency = 'USD', compact = false): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  const curr = currency.toUpperCase();

  if (curr === 'GBX') {
    return `${value.toFixed(2)}p`;
  }

  if (compact && Math.abs(value) >= 1_000_000) {
    const sym = CURRENCY_SYMBOL_MAP[curr] ?? `${curr} `;
    if (Math.abs(value) >= 1_000_000_000_000) return `${sym}${(value / 1_000_000_000_000).toFixed(2)}T`;
    if (Math.abs(value) >= 1_000_000_000) return `${sym}${(value / 1_000_000_000).toFixed(2)}B`;
    return `${sym}${(value / 1_000_000).toFixed(2)}M`;
  }

  const maxDigits = curr === 'JPY' || curr === 'KRW' ? 0 : Math.abs(value) < 1 ? 4 : 2;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: curr,
      minimumFractionDigits: curr === 'JPY' || curr === 'KRW' ? 0 : 2,
      maximumFractionDigits: maxDigits,
    }).format(value);
  } catch {
    const sym = CURRENCY_SYMBOL_MAP[curr] ?? `${curr} `;
    return `${sym}${value.toFixed(maxDigits)}`;
  }
}

export function formatSignedMoney(value: number | null | undefined, currency = 'USD'): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  const sign = value > 0 ? '+' : value < 0 ? '-' : '';
  return `${sign}${formatMoney(Math.abs(value), currency)}`;
}

export function formatSignedPercent(value: number | null | undefined, digits = 2): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  const sign = value > 0 ? '+' : value < 0 ? '-' : '';
  return `${sign}${Math.abs(value).toFixed(digits)}%`;
}

export function formatVolume(volume: number | null | undefined): string {
  if (typeof volume !== 'number' || !Number.isFinite(volume) || volume <= 0) return '—';
  if (volume >= 1_000_000_000) return `${(volume / 1_000_000_000).toFixed(2)}B`;
  if (volume >= 1_000_000) return `${(volume / 1_000_000).toFixed(2)}M`;
  if (volume >= 1_000) return `${(volume / 1_000).toFixed(1)}K`;
  return volume.toLocaleString('en-US');
}

export function formatTimeShort(timestampMs: number | null): string {
  if (!timestampMs) return 'Not synced';
  return new Date(timestampMs).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function formatDateAxis(dateStr: string, range: string): string {
  if (!dateStr) return '';
  if (range === '1D') {
    const parts = dateStr.split(' ');
    return parts[parts.length - 1] ?? dateStr;
  }
  if (range === '5D') {
    return dateStr.slice(0, 6);
  }
  if (range === '5Y') {
    return dateStr.slice(0, 4);
  }
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr.slice(5);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function normalizeToUsd(amount: number, currency: string, fxRates: Record<string, number>): number | null {
  const curr = currency.toUpperCase();
  if (curr === 'USD') return amount;
  const rate = fxRates[curr];
  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) return null;
  return amount * rate;
}
