import { describe, expect, it } from 'vitest';
import { array, assert, integer, property } from 'fast-check';
import { linearRegression, slopePValue } from '../stats/regression';
import {
  adjustFDR, correlate, isNotable, isStructuralPair, strengthOf, MIN_PAIRS_TO_DISPLAY,
} from '../stats/correlation';
import type { Point } from '../types';

const rising40 = Array.from({ length: 40 }, (_, i) => i);

const points = (values: readonly (number | null)[]): Point[] =>
  values.map((v, i) => ({
    date: `2026-0${Math.floor(i / 28) + 1}-${String((i % 28) + 1).padStart(2, '0')}`,
    value: v,
    n: v === null ? 0 : 1,
  }));

describe('linearRegression', () => {
  it('recovers a known line exactly', () => {
    const r = linearRegression([0, 1, 2, 3, 4], [2, 5, 8, 11, 14]);
    expect(r?.slope).toBeCloseTo(3);
    expect(r?.intercept).toBeCloseTo(2);
    expect(r?.r2).toBeCloseTo(1);
    expect(r?.residualStdError).toBeCloseTo(0);
  });

  it('refuses below three points or with no x-variance', () => {
    expect(linearRegression([1, 2], [1, 2])).toBeNull();
    expect(linearRegression([5, 5, 5], [1, 2, 3])).toBeNull();
  });

  it('reports near-zero fit for flat data', () => {
    const r = linearRegression([0, 1, 2, 3], [5, 5, 5, 5]);
    expect(r?.slope).toBeCloseTo(0);
    expect(r?.r2).toBe(1); // no residual and no total variance
  });

  it('negates the slope when the series is reversed', () => {
    assert(
      property(array(integer({ min: -100, max: 100 }), { minLength: 4, maxLength: 30 }),
        (ys) => {
          const xs = ys.map((_, i) => i);
          const a = linearRegression(xs, ys);
          const b = linearRegression(xs, [...ys].reverse());
          if (!a || !b) return true;
          return Math.abs(a.slope + b.slope) < 1e-9;
        }),
    );
  });

  it('gives a significant p-value for a strong trend and not for noise', () => {
    const strong = linearRegression([0, 1, 2, 3, 4, 5, 6, 7], [1, 2, 3, 4, 5, 6, 7, 8]);
    expect(slopePValue(strong!)).toBeLessThan(0.01);
    const noisy = linearRegression([0, 1, 2, 3, 4, 5], [3, 1, 4, 1, 5, 2]);
    expect(slopePValue(noisy!)).toBeGreaterThan(0.2);
  });
});

describe('correlate', () => {
  const rising = Array.from({ length: 30 }, (_, i) => i);

  it('finds a perfect positive relationship', () => {
    const r = correlate(points(rising), points(rising));
    expect(r.pearson).toBeCloseTo(1);
    expect(r.spearman).toBeCloseTo(1);
    expect(r.n).toBe(30);
  });

  it('finds a perfect negative relationship', () => {
    const r = correlate(points(rising), points([...rising].reverse()));
    expect(r.pearson).toBeCloseTo(-1);
  });

  it('refuses below the display threshold and says what is needed', () => {
    const r = correlate(points(rising.slice(0, 10)), points(rising.slice(0, 10)));
    expect(r.sufficient).toBe(false);
    expect(r.pearson).toBeNull();
    expect(r.needed).toBe(MIN_PAIRS_TO_DISPLAY - 10);
  });

  it('drops gaps pairwise rather than zero-filling them', () => {
    const withGaps = rising.map((v, i) => (i % 3 === 0 ? null : v));
    const r = correlate(points(withGaps), points(rising));
    expect(r.n).toBe(withGaps.filter((v) => v !== null).length);
  });

  it('returns null for zero variance rather than pretending r is 0', () => {
    const flat = Array.from({ length: 30 }, () => 5);
    expect(correlate(points(flat), points(rising)).pearson).toBeNull();
  });

  it('is invariant to positive scaling and to shifting', () => {
    assert(
      property(
        array(integer({ min: 1, max: 200 }), { minLength: 25, maxLength: 40 }),
        integer({ min: 1, max: 20 }),
        integer({ min: -50, max: 50 }),
        (ys, scale, shift) => {
          const xs = ys.map((_, i) => i);
          const base = correlate(points(xs), points(ys)).pearson;
          const moved = correlate(points(xs), points(ys.map((v) => v * scale + shift))).pearson;
          if (base === null || moved === null) return true;
          return Math.abs(base - moved) < 1e-9;
        }),
    );
  });

  it('separates Spearman from Pearson on a monotonic but non-linear pair', () => {
    const exponential = rising.map((v) => Math.exp(v / 5));
    const r = correlate(points(rising), points(exponential));
    expect(r.spearman).toBeCloseTo(1);
    expect(r.pearson as number).toBeLessThan(0.95);
  });
});

describe('adjustFDR', () => {
  it('leaves a single p-value unchanged', () => {
    expect(adjustFDR([0.01])?.[0]).toBeCloseTo(0.01);
  });

  it('raises q above p as the family grows', () => {
    const q = adjustFDR([0.001, 0.02, 0.03, 0.5]);
    expect(q[0] as number).toBeCloseTo(0.004);
    expect(q[3] as number).toBeCloseTo(0.5);
    q.forEach((v, i) => expect(v as number).toBeGreaterThanOrEqual([0.001, 0.02, 0.03, 0.5][i] as number));
  });

  it('is monotonic, so a smaller p never yields a larger q', () => {
    const q = adjustFDR([0.001, 0.01, 0.02, 0.04, 0.2]);
    for (let i = 1; i < q.length; i++) {
      expect(q[i] as number).toBeGreaterThanOrEqual(q[i - 1] as number);
    }
  });

  it('rejects pure noise — the whole point of the correction', () => {
    // 200 independent tests at alpha 0.05 would surface ~10 false findings.
    let rng = 42;
    const random = () => { rng = (rng * 1103515245 + 12345) % 2147483648; return rng / 2147483648; };
    const noise = Array.from({ length: 200 }, () => random());
    const q = adjustFDR(noise);
    const notable = q.filter((v) => v !== null && v < 0.05).length;
    expect(notable).toBe(0);
  });

  it('preserves nulls for pairs that were never tested', () => {
    expect(adjustFDR([0.01, null, 0.02])[1]).toBeNull();
  });
});

describe('strength and notability', () => {
  it('bands by absolute effect size', () => {
    expect(strengthOf(0.05)).toBe('negligible');
    expect(strengthOf(-0.3)).toBe('weak');
    expect(strengthOf(0.5)).toBe('moderate');
    expect(strengthOf(-0.8)).toBe('strong');
  });

  it('requires n, effect size and q together', () => {
    const strong = correlate(points(Array.from({ length: 40 }, (_, i) => i)),
                             points(Array.from({ length: 40 }, (_, i) => i)));
    expect(isNotable(strong, 0.001)).toBe(true);
    expect(isNotable(strong, 0.9)).toBe(false);      // fails q
    expect(isNotable({ ...strong, n: 25 }, 0.001)).toBe(false); // fails n
    expect(isNotable({ ...strong, pearson: 0.1 }, 0.001)).toBe(false); // fails effect size
  });
});

describe('structural pairs', () => {
  it('recognises arithmetic relationships in both orders', () => {
    expect(isStructuralPair('work.billable_s', 'work.income_accrued_minor')).toBe(true);
    expect(isStructuralPair('work.income_accrued_minor', 'work.billable_s')).toBe(true);
    expect(isStructuralPair('fitness.workouts', 'fitness.training_volume_g')).toBe(true);
  });

  it('leaves genuine cross-domain pairs alone', () => {
    expect(isStructuralPair('sleep.duration_s', 'work.deep_work_s')).toBe(false);
    expect(isStructuralPair('nutrition.protein_g', 'fitness.training_volume_g')).toBe(false);
  });

  it('never marks a structural pair notable, however strong', () => {
    const perfect = correlate(points(rising40), points(rising40));
    expect(isNotable(perfect, 0.0001)).toBe(true);
    expect(
      isNotable(perfect, 0.0001, { a: 'work.billable_s', b: 'work.income_accrued_minor' }),
    ).toBe(false);
  });
});
