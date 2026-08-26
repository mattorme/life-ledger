import type { Grain, LocalDate } from '@/lib/date';

export type { Grain, LocalDate };

export type MetricValueType =
  | 'count' | 'duration_s' | 'distance_m' | 'mass_g' | 'volume_ml'
  | 'energy_kcal' | 'money_minor' | 'ratio' | 'score';

export type Aggregation = 'sum' | 'avg' | 'last' | 'max' | 'min';
export type Direction = 'higher_better' | 'lower_better' | 'target_band' | 'neutral';

/**
 * How absence is interpreted. Getting this wrong silently corrupts every
 * average and correlation downstream. See docs/03-data-model.md §15.
 */
export type MissingPolicy = 'zero' | 'carry_forward' | 'gap';

export type DomainId =
  | 'work' | 'finance' | 'fitness' | 'nutrition'
  | 'learning' | 'languages' | 'sleep' | 'wellbeing';

export interface MetricDefinition {
  readonly slug: string;
  readonly domainId: DomainId;
  readonly displayName: string;
  readonly valueType: MetricValueType;
  readonly canonicalUnit: string;
  /** How to collapse observations within a day. */
  readonly dailyAggregation: Aggregation;
  /** How to collapse days into a week/month/year. Body weight is avg; hours are sum. */
  readonly periodAggregation: Aggregation;
  readonly direction: Direction;
  readonly missingPolicy: MissingPolicy;
  readonly displayPrecision: number;
  readonly correlatable: boolean;
}

/** One bucket. `value: null` is a real gap, never a zero. */
export interface Point {
  readonly date: LocalDate;
  readonly value: number | null;
  readonly n: number;
}

export interface Series {
  readonly metric: MetricDefinition;
  readonly grain: Grain;
  readonly points: readonly Point[];
  /** Logged buckets ÷ elapsed buckets, 0–1. Travels with the series so every
   *  display can state its denominator. */
  readonly coverage: number;
}

/** A raw daily rollup row, as stored. */
export interface DailyRollup {
  readonly metricSlug: string;
  readonly date: LocalDate;
  readonly total: number;
  readonly n: number;
  readonly mean: number;
  readonly min: number;
  readonly max: number;
  readonly last: number;
}
