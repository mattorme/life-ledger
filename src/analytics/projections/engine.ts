import { daysBetween, shiftDays, type LocalDate } from '@/lib/date';
import type { Series } from '../types';
import { linearRegression } from '../stats/regression';
import { observed } from '../core/series';

export type ProjectionMethod = 'linear' | 'rate' | 'compound';
export type Confidence = 'insufficient' | 'low' | 'moderate' | 'high';

export interface ProjectionPoint {
  readonly date: LocalDate;
  readonly value: number;
  readonly lower: number | null;
  readonly upper: number | null;
}

export interface ProjectionResult {
  readonly method: ProjectionMethod;
  readonly window: { from: LocalDate; to: LocalDate; n: number; coverage: number };
  readonly params: Readonly<Record<string, number>>;
  readonly points: readonly ProjectionPoint[];
  readonly confidence: Confidence;
  readonly caveats: readonly string[];
  readonly basisLabel: string;
}

/**
 * The engine is allowed to refuse. Because this is a discriminated union, a
 * component cannot render a number the engine declined to produce — it is a
 * compile error rather than a code review. See docs/05-projections-engine.md.
 */
export type ProjectionOutcome =
  | { readonly ok: true; readonly result: ProjectionResult }
  | { readonly ok: false; readonly reason: 'insufficient_data' | 'no_trend'; readonly needed: string };

const MIN_OBS: Record<ProjectionMethod, number> = { linear: 14, rate: 21, compound: 3 };

interface ConfidenceInput {
  readonly n: number;
  readonly minN: number;
  readonly coverage: number;
  readonly fitQuality: number;
  readonly daysSinceLast: number;
  readonly horizonRatio: number;
}

/** Deterministic, and tested — not a vibe. See docs/05 §3. */
export function assessConfidence(i: ConfidenceInput): { confidence: Confidence; caveats: string[] } {
  const caveats: string[] = [];
  if (i.n < i.minN) return { confidence: 'insufficient', caveats };

  let level: Confidence = i.fitQuality >= 0.7 ? 'high' : i.fitQuality >= 0.4 ? 'moderate' : 'low';
  const cap = (c: Confidence): void => {
    const order: Confidence[] = ['insufficient', 'low', 'moderate', 'high'];
    if (order.indexOf(c) < order.indexOf(level)) level = c;
  };

  if (i.coverage < 0.4) {
    cap('low');
    caveats.push(`Only ${Math.round(i.coverage * 100)}% of days in the window were logged`);
  }
  if (i.daysSinceLast > 14) {
    cap('low');
    caveats.push(`No data logged in the last ${i.daysSinceLast} days`);
  }
  // Projecting five years from ninety days is the request the UI receives most
  // often, and it must not be answered confidently.
  if (i.horizonRatio > 2) {
    cap('low');
    caveats.push('Projecting much further ahead than the data observed');
  } else if (i.horizonRatio > 1) {
    cap('moderate');
  }
  if (i.fitQuality < 0.3) caveats.push('The trend is weak relative to day-to-day variation');

  return { confidence: level, caveats };
}

const basisLabel = (days: number, logged: number): string =>
  `Based on your last ${days} days (${logged} logged)`;

/** OLS extrapolation with a prediction interval from residual spread. */
export function projectLinear(series: Series, horizon: readonly LocalDate[]): ProjectionOutcome {
  const pts = series.points;
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (!first || !last) return { ok: false, reason: 'insufficient_data', needed: 'any data' };

  const xs: number[] = [];
  const ys: number[] = [];
  let lastObservedDate: LocalDate | null = null;

  for (const p of pts) {
    if (p.value === null) continue;
    xs.push(daysBetween(first.date, p.date));
    ys.push(p.value);
    lastObservedDate = p.date;
  }

  const n = ys.length;
  const minN = MIN_OBS.linear;
  if (n < minN) {
    return { ok: false, reason: 'insufficient_data', needed: `${minN - n} more logged days` };
  }

  const reg = linearRegression(xs, ys);
  if (!reg) return { ok: false, reason: 'no_trend', needed: 'more variation in the data' };

  const observedSpan = daysBetween(first.date, last.date) || 1;
  const horizonSpan = horizon.length > 0 ? daysBetween(last.date, horizon[horizon.length - 1] as LocalDate) : 0;

  const { confidence, caveats } = assessConfidence({
    n, minN,
    coverage: series.coverage,
    fitQuality: Math.max(0, reg.r2),
    daysSinceLast: lastObservedDate ? daysBetween(lastObservedDate, last.date) : 0,
    horizonRatio: horizonSpan / observedSpan,
  });

  if (confidence === 'insufficient') {
    return { ok: false, reason: 'insufficient_data', needed: `${minN - n} more logged days` };
  }

  const points = horizon.map((date) => {
    const x = daysBetween(first.date, date);
    const value = reg.intercept + reg.slope * x;
    // Prediction interval widens with distance from the centre of the data.
    const leverage = Math.sqrt(1 + 1 / reg.n + (x - reg.meanX) ** 2 / reg.sumSqDevX);
    const margin = 1.96 * reg.residualStdError * leverage;
    return { date, value, lower: value - margin, upper: value + margin };
  });

  return {
    ok: true,
    result: {
      method: 'linear',
      window: { from: first.date, to: last.date, n, coverage: series.coverage },
      params: { slope: reg.slope, intercept: reg.intercept, r2: reg.r2, residualStdError: reg.residualStdError },
      points,
      confidence,
      caveats,
      basisLabel: basisLabel(observedSpan + 1, n),
    },
  };
}

/** Mean daily rate × days remaining — the goal-completion method. */
export function projectRate(
  series: Series,
  horizon: readonly LocalDate[],
  startingFrom = 0,
): ProjectionOutcome {
  const values = observed(series);
  const minN = MIN_OBS.rate;
  const first = series.points[0];
  const last = series.points[series.points.length - 1];
  if (!first || !last) return { ok: false, reason: 'insufficient_data', needed: 'any data' };

  if (values.length < minN) {
    return { ok: false, reason: 'insufficient_data', needed: `${minN - values.length} more logged days` };
  }

  const elapsed = Math.max(1, daysBetween(first.date, last.date) + 1);
  const total = values.reduce((a, b) => a + b, 0);
  const ratePerDay = total / elapsed;

  const mean = total / values.length;
  const sd =
    values.length < 2
      ? 0
      : Math.sqrt(values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (values.length - 1));
  const cv = mean === 0 ? 1 : Math.min(1, sd / Math.abs(mean));

  const horizonSpan = horizon.length > 0 ? daysBetween(last.date, horizon[horizon.length - 1] as LocalDate) : 0;
  const { confidence, caveats } = assessConfidence({
    n: values.length, minN,
    coverage: series.coverage,
    fitQuality: 1 - cv,
    daysSinceLast: 0,
    horizonRatio: horizonSpan / elapsed,
  });

  const points = horizon.map((date) => {
    const days = daysBetween(last.date, date);
    const value = startingFrom + ratePerDay * days;
    const margin = 1.96 * (sd / Math.sqrt(values.length)) * days;
    return { date, value, lower: value - margin, upper: value + margin };
  });

  return {
    ok: true,
    result: {
      method: 'rate',
      window: { from: first.date, to: last.date, n: values.length, coverage: series.coverage },
      params: { ratePerDay, stdDev: sd, coefficientOfVariation: cv },
      points,
      confidence,
      caveats,
      basisLabel: basisLabel(elapsed, values.length),
    },
  };
}

export interface CompoundInput {
  readonly principal: number;
  readonly monthlyContribution: number;
  /** Nominal annual return, e.g. 0.07. */
  readonly annualRate: number;
  readonly annualInflation: number;
  readonly months: number;
  readonly startDate: LocalDate;
}

export interface CompoundScenario {
  readonly label: 'conservative' | 'expected' | 'optimistic';
  readonly annualRate: number;
  readonly points: readonly ProjectionPoint[];
  readonly finalNominal: number;
  readonly finalReal: number;
}

/**
 * Future value of a principal plus monthly contributions.
 * Uncertainty here is dominated by market return, which cannot be estimated
 * from the user's own data — so we show labelled scenarios rather than a
 * statistical interval that would imply a rigour it does not have.
 */
export function projectCompound(input: CompoundInput): CompoundScenario[] {
  const scenarios: ReadonlyArray<{ label: CompoundScenario['label']; rate: number }> = [
    { label: 'conservative', rate: input.annualRate - 0.03 },
    { label: 'expected', rate: input.annualRate },
    { label: 'optimistic', rate: input.annualRate + 0.03 },
  ];

  return scenarios.map(({ label, rate }) => {
    const monthly = rate / 12;
    const points: ProjectionPoint[] = [];
    let balance = input.principal;

    for (let m = 1; m <= input.months; m++) {
      // Contribution at period start, then growth.
      balance = (balance + input.monthlyContribution) * (1 + monthly);
      points.push({
        date: shiftDays(input.startDate, Math.round(m * 30.44)),
        value: balance,
        lower: null,
        upper: null,
      });
    }

    const years = input.months / 12;
    return {
      label,
      annualRate: rate,
      points,
      finalNominal: balance,
      finalReal: balance / (1 + input.annualInflation) ** years,
    };
  });
}
