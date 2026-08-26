import type { Money } from './money';

const DEFAULT_LOCALE = 'en-AU';

export function formatMoney(
  m: Money,
  opts: { compact?: boolean; showCents?: boolean; locale?: string } = {},
): string {
  const { compact = false, showCents = Math.abs(m.minor) < 100_000, locale = DEFAULT_LOCALE } = opts;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: m.currency,
    notation: compact ? 'compact' : 'standard',
    minimumFractionDigits: showCents ? 2 : 0,
    maximumFractionDigits: showCents ? 2 : 0,
  }).format(m.minor / 100);
}

export function formatNumber(
  value: number,
  opts: { decimals?: number; compact?: boolean; locale?: string } = {},
): string {
  const { decimals = 0, compact = false, locale = DEFAULT_LOCALE } = opts;
  return new Intl.NumberFormat(locale, {
    notation: compact ? 'compact' : 'standard',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

/** Ratio (0–1) to a display percentage. */
export function formatPercent(ratio: number, decimals = 0): string {
  return `${(ratio * 100).toFixed(decimals)}%`;
}

/** Seconds to a compact human duration: 3h 25m, 45m, 12s. */
export function formatDuration(seconds: number, opts: { style?: 'short' | 'clock' } = {}): string {
  const total = Math.max(0, Math.round(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;

  if (opts.style === 'clock') {
    return h > 0
      ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      : `${m}:${String(s).padStart(2, '0')}`;
  }
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
}

/** Seconds to decimal hours, for rates and averages. */
export const toHours = (seconds: number): number => seconds / 3600;

export function formatSignedDelta(
  value: number,
  format: (n: number) => string = (n) => formatNumber(n),
): string {
  if (value === 0) return format(0);
  return `${value > 0 ? '+' : '−'}${format(Math.abs(value))}`;
}
