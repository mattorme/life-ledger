import type { Point } from '../types';
import { tTestPValue } from './regression';

/** Nothing is shown below this many paired buckets. */
export const MIN_PAIRS_TO_DISPLAY = 20;
/** Nothing is called "notable" below these. */
export const MIN_PAIRS_NOTABLE = 30;
export const MIN_ABS_R_NOTABLE = 0.3;
export const MAX_Q_NOTABLE = 0.05;

export interface CorrelationResult {
  readonly n: number;
  readonly pearson: number | null;
  readonly spearman: number | null;
  readonly pValue: number | null;
  readonly lagDays: number;
  readonly sufficient: boolean;
  /** How many more paired days are needed, when insufficient. */
  readonly needed: number;
}

const pearsonOf = (xs: readonly number[], ys: readonly number[]): number | null => {
  const n = xs.length;
  if (n < 3) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = (xs[i] as number) - mx;
    const dy = (ys[i] as number) - my;
    sxy += dx * dy; sxx += dx * dx; syy += dy * dy;
  }
  // Zero variance: the relationship is undefined, not zero.
  if (sxx === 0 || syy === 0) return null;
  return sxy / Math.sqrt(sxx * syy);
};

/** Average ranks, so ties do not distort Spearman. */
const rank = (values: readonly number[]): number[] => {
  const indexed = values.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const ranks = new Array<number>(values.length);
  let i = 0;
  while (i < indexed.length) {
    let j = i;
    while (j + 1 < indexed.length && indexed[j + 1]!.v === indexed[i]!.v) j++;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) ranks[indexed[k]!.i] = avg;
    i = j + 1;
  }
  return ranks;
};

/**
 * Pairs two series on date, applying `lagDays` to series B (lag +1 means
 * "yesterday's A against today's B"). Gaps are dropped pairwise — never
 * zero-filled — and the surviving n is what gets reported.
 */
export function correlate(
  a: readonly Point[],
  b: readonly Point[],
  lagDays = 0,
): CorrelationResult {
  const bByDate = new Map(b.map((p) => [p.date, p.value]));
  const xs: number[] = [];
  const ys: number[] = [];

  for (let i = 0; i < a.length; i++) {
    const pa = a[i] as Point;
    if (pa.value === null) continue;
    const target = a[i + lagDays];
    if (!target) continue;
    const vb = bByDate.get(target.date);
    if (vb === null || vb === undefined) continue;
    xs.push(pa.value);
    ys.push(vb);
  }

  const n = xs.length;
  if (n < MIN_PAIRS_TO_DISPLAY) {
    return {
      n, pearson: null, spearman: null, pValue: null, lagDays,
      sufficient: false, needed: MIN_PAIRS_TO_DISPLAY - n,
    };
  }

  const pearson = pearsonOf(xs, ys);
  const spearman = pearsonOf(rank(xs), rank(ys));
  const pValue =
    pearson === null || Math.abs(pearson) >= 1
      ? pearson === null ? null : 0
      : tTestPValue(Math.abs(pearson) * Math.sqrt((n - 2) / (1 - pearson * pearson)), n - 2);

  return { n, pearson, spearman, pValue, lagDays, sufficient: true, needed: 0 };
}

/**
 * Benjamini–Hochberg FDR control. With ~40 metrics there are thousands of
 * candidate pairs; without this, dozens of pure-noise "findings" per user are
 * the expected outcome. See docs/04-analytics-engine.md §6.
 */
export function adjustFDR(pValues: readonly (number | null)[]): (number | null)[] {
  const valid = pValues
    .map((p, i) => ({ p, i }))
    .filter((e): e is { p: number; i: number } => e.p !== null)
    .sort((a, b) => a.p - b.p);

  const m = valid.length;
  const out = new Array<number | null>(pValues.length).fill(null);
  let prev = 1;

  for (let k = m - 1; k >= 0; k--) {
    const entry = valid[k] as { p: number; i: number };
    const q = Math.min(prev, (entry.p * m) / (k + 1));
    out[entry.i] = q;
    prev = q;
  }
  return out;
}

export type Strength = 'negligible' | 'weak' | 'moderate' | 'strong';

export function strengthOf(r: number): Strength {
  const a = Math.abs(r);
  if (a < 0.2) return 'negligible';
  if (a < 0.4) return 'weak';
  if (a < 0.6) return 'moderate';
  return 'strong';
}

/**
 * Pairs where one metric is derived from the other, or where both are slices
 * of the same total. Their correlation is arithmetic, not a finding — income
 * accrued IS billable hours times a rate, so r ~ 1 says nothing about the
 * user's life. Presenting these as discoveries devalues the real ones.
 */
const STRUCTURAL_PAIRS: readonly (readonly [string, string])[] = [
  ['work.hours_s', 'work.billable_s'],
  ['work.hours_s', 'work.deep_work_s'],
  ['work.hours_s', 'work.meeting_s'],
  ['work.hours_s', 'work.income_accrued_minor'],
  ['work.billable_s', 'work.income_accrued_minor'],
  ['work.billable_s', 'work.deep_work_s'],
  ['work.billable_s', 'work.meeting_s'],
  ['work.deep_work_s', 'work.meeting_s'],
  ['work.deep_work_s', 'work.income_accrued_minor'],
  ['work.meeting_s', 'work.income_accrued_minor'],
  ['fitness.workouts', 'fitness.training_volume_g'],
  ['nutrition.energy_kcal', 'nutrition.protein_g'],
];

export function isStructuralPair(a: string, b: string): boolean {
  return STRUCTURAL_PAIRS.some(
    ([x, y]) => (x === a && y === b) || (x === b && y === a),
  );
}

export const isNotable = (
  r: CorrelationResult,
  qValue: number | null,
  pair?: { readonly a: string; readonly b: string },
): boolean =>
  r.sufficient &&
  !(pair && isStructuralPair(pair.a, pair.b)) &&
  r.n >= MIN_PAIRS_NOTABLE &&
  r.pearson !== null &&
  Math.abs(r.pearson) >= MIN_ABS_R_NOTABLE &&
  qValue !== null &&
  qValue < MAX_Q_NOTABLE;
