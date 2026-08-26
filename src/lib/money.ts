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
