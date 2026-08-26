import type { Money } from './money';

const DEFAULT_LOCALE = 'en-AU';

const UNITS = [
  { threshold: 1e12, suffix: 'T' },
  { threshold: 1e9, suffix: 'B' },
  { threshold: 1e6, suffix: 'M' },
  { threshold: 1e3, suffix: 'K' },
] as const;

/**
 * Compact notation, implemented rather than delegated.
 *
 * Hermes ships a reduced Intl, and `notation: 'compact'` is silently ignored
 * there — so the same code rendered "236K kg" on web and "236,460 kg" on
 * device. Formatting a number must not depend on which engine is running it.
 */
export function compactNumber(value: number, maxDecimals = 1): string {
  const abs = Math.abs(value);
  const unit = UNITS.find((u) => abs >= u.threshold);
  if (!unit) return trimZeros(value.toFixed(abs < 10 && !Number.isInteger(value) ? maxDecimals : 0));

  const scaled = value / unit.threshold;
  const decimals = Math.abs(scaled) < 10 ? maxDecimals : 0;
  return `${trimZeros(scaled.toFixed(decimals))}${unit.suffix}`;
}

const trimZeros = (s: string): string =>
  s.includes('.') ? s.replace(/\.?0+$/, '') : s;

/** Thousands separators, without relying on Intl's optional features. */
function groupDigits(value: number, decimals: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatMoney(
  m: Money,
  opts: { compact?: boolean; showCents?: boolean; locale?: string } = {},
): string {
  const { compact = false, showCents = Math.abs(m.minor) < 100_000, locale = DEFAULT_LOCALE } = opts;
  const major = m.minor / 100;
  const symbol = currencySymbol(m.currency);

  if (compact) {
    return `${major < 0 ? '-' : ''}${symbol}${compactNumber(Math.abs(major))}`;
  }
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: m.currency,
    minimumFractionDigits: showCents ? 2 : 0,
    maximumFractionDigits: showCents ? 2 : 0,
  }).format(major);
}

const CURRENCY_SYMBOLS: Readonly<Record<string, string>> = {
  AUD: '$', USD: '$', NZD: '$', CAD: '$',
  EUR: '\u20AC', GBP: '\u00A3', JPY: '\u00A5', CHF: 'CHF ',
};

/**
 * A lookup, not Intl.
 *
 * Hermes ships a reduced Intl: `formatToParts` is absent entirely, and
 * `notation: 'compact'` is ignored. Anything beyond basic `format()` has to be
 * implemented here or it will work in Node and crash on device.
 */
function currencySymbol(currency: string): string {
  return CURRENCY_SYMBOLS[currency] ?? `${currency} `;
}

export function formatNumber(
  value: number,
  opts: { decimals?: number; compact?: boolean; locale?: string } = {},
): string {
  const { decimals = 0, compact = false, locale = DEFAULT_LOCALE } = opts;
  return compact ? compactNumber(value) : groupDigits(value, decimals, locale);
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
