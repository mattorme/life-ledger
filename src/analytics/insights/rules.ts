import type { Series } from '../types';
import { describe } from '../core/descriptive';
import { computeStreaks } from '../core/streaks';
import { compare } from '../core/compare';
import { linearRegression, slopePValue } from '../stats/regression';
import { bucket } from '../core/series';

export type InsightProvenance = 'derived' | 'trend' | 'correlation' | 'projection' | 'goal';

export interface Insight {
  readonly id: string;
  readonly provenance: InsightProvenance;
  readonly title: string;
  readonly body: string;
  /** The exact numbers this claim rests on, so it can always be expanded. */
  readonly supporting: Readonly<Record<string, number | string>>;
  readonly domainId: string;
  /** Higher surfaces first. Derived from effect size, never from novelty. */
  readonly weight: number;
}

/** A change this many standard deviations from the mean is worth mentioning. */
const NOTABLE_SIGMA = 2;
/** Coverage below this is a tracking problem, not a behaviour finding. */
const COVERAGE_FLOOR = 0.35;
const MIN_BUCKETS_FOR_TREND = 8;

interface RuleContext {
  readonly current: Series;
  readonly previous: Series;
  readonly longWindow: Series;
}

/**
 * The deterministic tier. Every insight the product shows originates here or
 * from the correlation cache — the AI layer selects and narrates these, it
 * does not discover them. That is what makes fabrication structurally
 * impossible rather than merely discouraged. See docs/04 §8.
 */
export function evaluateRules(ctx: RuleContext): readonly Insight[] {
  return [
    coverageRule(ctx),
    periodChangeRule(ctx),
    trendRule(ctx),
    personalBestRule(ctx),
    streakRule(ctx),
  ].filter((i): i is Insight => i !== null);
}

/**
 * Stock metrics — net worth, body weight — carry their last value forward.
 * A weekly balance snapshot is complete data, not sparse data, and a value
 * that carries forward trivially satisfies any streak. Rules that assume
 * daily logging do not apply to them.
 */
const isStockMetric = (series: Series): boolean =>
  series.metric.missingPolicy === 'carry_forward';

function coverageRule({ current }: RuleContext): Insight | null {
  if (isStockMetric(current)) return null;

  const { coverage } = current;
  if (coverage >= COVERAGE_FLOOR || current.points.length < 14) return null;

  const logged = Math.round(coverage * current.points.length);
  return {
    id: `coverage:${current.metric.slug}`,
    provenance: 'derived',
    title: `${current.metric.displayName} is barely being logged`,
    body:
      `Logged on ${logged} of the last ${current.points.length} days. Statistics for this ` +
      `metric will be unreliable until there is more to work with.`,
    supporting: { loggedDays: logged, elapsedDays: current.points.length, coverage },
    domainId: current.metric.domainId,
    // Surfaced ahead of behaviour findings: thin data invalidates those.
    weight: 90,
  };
}

function periodChangeRule({ current, previous, longWindow }: RuleContext): Insight | null {
  const history = describe(longWindow);
  if (history.stdDev === null || history.stdDev === 0 || history.mean === null) return null;
  if (current.coverage < COVERAGE_FLOOR) return null;

  // Both sides must be daily means. Comparing this period's TOTAL against a
  // daily mean and daily standard deviation makes every period look like a
  // 30-sigma event — the same grain-mixing bug as docs/04 §4 warns about.
  const currentStats = describe(current);
  if (currentStats.mean === null || currentStats.n < 7) return null;

  const sigma = Math.abs(currentStats.mean - history.mean) / history.stdDev;
  if (sigma < NOTABLE_SIGMA) return null;

  const direction = currentStats.mean > history.mean ? 'higher' : 'lower';
  const comparison = compare(current, previous, 'previous');
  return {
    id: `change:${current.metric.slug}`,
    provenance: 'derived',
    title: `${current.metric.displayName} is unusually ${direction}`,
    body:
      `This period sits ${sigma.toFixed(1)} standard deviations from your usual level. ` +
      `That is a real departure rather than ordinary variation.`,
    supporting: {
      currentDailyMean: Number(currentStats.mean.toFixed(2)),
      historicalDailyMean: Number(history.mean.toFixed(2)),
      standardDeviations: Number(sigma.toFixed(2)),
      historyDays: history.n,
      versusPreviousPeriod: comparison.percent === null ? 'n/a' : Number(comparison.percent.toFixed(3)),
    },
    domainId: current.metric.domainId,
    weight: 70 + Math.min(20, sigma * 4),
  };
}

function trendRule({ longWindow }: RuleContext): Insight | null {
  const weekly = bucket(longWindow, 'week');
  const observed = weekly.points.filter((p) => p.value !== null);
  if (observed.length < MIN_BUCKETS_FOR_TREND) return null;

  const regression = linearRegression(
    observed.map((_, i) => i),
    observed.map((p) => p.value as number),
  );
  if (!regression) return null;

  // Only call it a trend when the slope is significantly different from zero.
  if (slopePValue(regression) >= 0.05) return null;

  const direction = regression.slope > 0 ? 'rising' : 'falling';
  return {
    id: `trend:${longWindow.metric.slug}`,
    provenance: 'trend',
    title: `${longWindow.metric.displayName} is ${direction}`,
    body:
      `Over ${observed.length} weeks the trend is ${direction}, and the slope is statistically ` +
      `distinguishable from flat. It describes the period measured, not what happens next.`,
    supporting: {
      slopePerWeek: Number(regression.slope.toFixed(4)),
      r2: Number(regression.r2.toFixed(3)),
      weeks: observed.length,
    },
    domainId: longWindow.metric.domainId,
    weight: 50 + Math.min(25, regression.r2 * 30),
  };
}

function personalBestRule({ current, longWindow }: RuleContext): Insight | null {
  const currentStats = describe(current);
  const history = describe(longWindow);
  if (currentStats.max === null || history.max === null || history.n < 20) return null;

  const better =
    longWindow.metric.direction === 'lower_better'
      ? currentStats.min !== null && history.min !== null && currentStats.min < history.min
      : currentStats.max >= history.max;

  if (!better) return null;

  return {
    id: `best:${current.metric.slug}`,
    provenance: 'derived',
    title: `Best ${current.metric.displayName.toLowerCase()} on record`,
    body: `This period contains your highest logged value across ${history.n} days of history.`,
    supporting: { value: currentStats.max, previousBest: history.max, historyDays: history.n },
    domainId: current.metric.domainId,
    weight: 60,
  };
}

function streakRule({ longWindow }: RuleContext): Insight | null {
  if (isStockMetric(longWindow)) return null;

  const stats = describe(longWindow);
  if (stats.mean === null || stats.mean <= 0) return null;

  const streaks = computeStreaks(longWindow, {
    threshold: stats.mean * 0.5,
    comparison: 'gte',
  });
  if (streaks.current < 7) return null;

  return {
    id: `streak:${longWindow.metric.slug}`,
    provenance: 'derived',
    title: `${streaks.current}-day run of ${longWindow.metric.displayName.toLowerCase()}`,
    body:
      streaks.current >= streaks.longest
        ? 'That is your longest run so far.'
        : `Your longest is ${streaks.longest} days.`,
    supporting: { current: streaks.current, longest: streaks.longest },
    domainId: longWindow.metric.domainId,
    weight: 40 + Math.min(20, streaks.current),
  };
}

export const rankInsights = (insights: readonly Insight[]): readonly Insight[] =>
  [...insights].sort((a, b) => b.weight - a.weight);
