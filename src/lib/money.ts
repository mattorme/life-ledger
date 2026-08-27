/**
 * Money is always integer minor units (cents). No floats, ever.
 * See docs/03-data-model.md §7.
 */

export interface Money {
  readonly minor: number;
  readonly currency: string;
}

export const money = (minor: number, currency = 'AUD'): Money => {
  if (!Number.isInteger(minor)) {
    throw new Error(`Money must be integer minor units, got ${minor}`);
  }
  return { minor, currency };
};

export const fromMajor = (major: number, currency = 'AUD'): Money =>
  money(Math.round(major * 100), currency);

export const toMajor = (m: Money): number => m.minor / 100;

const assertSame = (a: Money, b: Money): void => {
  if (a.currency !== b.currency) {
    throw new Error(`Currency mismatch: ${a.currency} vs ${b.currency}`);
  }
};

export const add = (a: Money, b: Money): Money => {
  assertSame(a, b);
  return money(a.minor + b.minor, a.currency);
};

export const subtract = (a: Money, b: Money): Money => {
  assertSame(a, b);
  return money(a.minor - b.minor, a.currency);
};

export const sum = (items: readonly Money[], currency = 'AUD'): Money =>
  items.reduce((acc, m) => add(acc, m), money(0, currency));

export const multiply = (a: Money, factor: number): Money =>
  money(Math.round(a.minor * factor), a.currency);

/**
 * Splits an amount into `n` parts that sum EXACTLY to the original.
 * The remainder is distributed one minor unit at a time from the front,
 * which is the standard approach and the one thing naive division gets wrong.
 */
export const allocate = (a: Money, n: number): readonly Money[] => {
  if (n <= 0 || !Number.isInteger(n)) throw new Error(`Invalid split count: ${n}`);
  const sign = a.minor < 0 ? -1 : 1;
  const abs = Math.abs(a.minor);
  const base = Math.floor(abs / n);
  const remainder = abs - base * n;
  return Array.from({ length: n }, (_, i) =>
    money(sign * (base + (i < remainder ? 1 : 0)), a.currency),
  );
};

/** Ratio of two amounts, or null when the base is zero. */
export const ratio = (a: Money, b: Money): number | null => {
  assertSame(a, b);
  return b.minor === 0 ? null : a.minor / b.minor;
};

/**
 * Converts between currencies at a given rate.
 *
 * The rate must be the one in force on the transaction's own date, not
 * today's — valuing a March transaction at today's rate silently rewrites
 * history every time the market moves. Callers get that rate from
 * `fx_rate_on`, which resolves the latest rate on or before a date.
 */
export function convert(amount: Money, toCurrency: string, rate: number): Money {
  if (amount.currency === toCurrency) return amount;
  if (!Number.isFinite(rate) || rate <= 0) {
    throw new Error(`Invalid exchange rate ${rate} for ${amount.currency}->${toCurrency}`);
  }
  // Rounded to whole minor units — a fraction of a cent is not money.
  return money(Math.round(amount.minor * rate), toCurrency);
}

/**
 * Sums amounts that may be in different currencies, converting each at its
 * own rate. Returns null when a rate is missing rather than silently
 * dropping or mis-adding a row.
 */
export function sumConverted(
  items: readonly { amount: Money; rate: number | null }[],
  baseCurrency: string,
): Money | null {
  let total = 0;
  for (const item of items) {
    if (item.amount.currency === baseCurrency) {
      total += item.amount.minor;
      continue;
    }
    if (item.rate === null) return null;
    total += convert(item.amount, baseCurrency, item.rate).minor;
  }
  return money(total, baseCurrency);
}
