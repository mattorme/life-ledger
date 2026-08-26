import type { DomainId, MetricDefinition } from './types';

const def = (m: MetricDefinition): MetricDefinition => m;

/**
 * System metrics. A new tracking domain registers here and every downstream
 * consumer — statistics, goals, projections, correlations — works immediately.
 * See docs/03-data-model.md §5.
 */
export const METRICS: Readonly<Record<string, MetricDefinition>> = {
  'work.hours_s': def({
    slug: 'work.hours_s', domainId: 'work', displayName: 'Hours worked', valueType: 'duration_s',
    canonicalUnit: 's', dailyAggregation: 'sum', periodAggregation: 'sum',
    direction: 'neutral', missingPolicy: 'zero', displayPrecision: 1, correlatable: true,
  }),
  'work.billable_s': def({
    slug: 'work.billable_s', domainId: 'work', displayName: 'Billable hours', valueType: 'duration_s',
    canonicalUnit: 's', dailyAggregation: 'sum', periodAggregation: 'sum',
    direction: 'higher_better', missingPolicy: 'zero', displayPrecision: 1, correlatable: true,
  }),
  'work.deep_work_s': def({
    slug: 'work.deep_work_s', domainId: 'work', displayName: 'Deep work', valueType: 'duration_s',
    canonicalUnit: 's', dailyAggregation: 'sum', periodAggregation: 'sum',
    direction: 'higher_better', missingPolicy: 'zero', displayPrecision: 1, correlatable: true,
  }),
  'work.meeting_s': def({
    slug: 'work.meeting_s', domainId: 'work', displayName: 'Meetings', valueType: 'duration_s',
    canonicalUnit: 's', dailyAggregation: 'sum', periodAggregation: 'sum',
    direction: 'lower_better', missingPolicy: 'zero', displayPrecision: 1, correlatable: true,
  }),
  'work.income_accrued_minor': def({
    // Accrued, never realised — this must not feed net worth. See docs/01 R6.
    slug: 'work.income_accrued_minor', domainId: 'work', displayName: 'Income accrued',
    valueType: 'money_minor', canonicalUnit: 'AUD_minor', dailyAggregation: 'sum',
    periodAggregation: 'sum', direction: 'higher_better', missingPolicy: 'zero',
    displayPrecision: 0, correlatable: true,
  }),
  'fitness.training_volume_g': def({
    slug: 'fitness.training_volume_g', domainId: 'fitness', displayName: 'Training volume',
    valueType: 'mass_g', canonicalUnit: 'g', dailyAggregation: 'sum', periodAggregation: 'sum',
    direction: 'higher_better', missingPolicy: 'zero', displayPrecision: 0, correlatable: true,
  }),
  'fitness.workouts': def({
    slug: 'fitness.workouts', domainId: 'fitness', displayName: 'Workouts', valueType: 'count',
    canonicalUnit: 'count', dailyAggregation: 'sum', periodAggregation: 'sum',
    direction: 'higher_better', missingPolicy: 'zero', displayPrecision: 0, correlatable: true,
  }),
  'fitness.body_mass_g': def({
    slug: 'fitness.body_mass_g', domainId: 'fitness', displayName: 'Body weight', valueType: 'mass_g',
    canonicalUnit: 'g', dailyAggregation: 'last', periodAggregation: 'avg',
    direction: 'target_band', missingPolicy: 'carry_forward', displayPrecision: 1, correlatable: true,
  }),
  'nutrition.energy_kcal': def({
    slug: 'nutrition.energy_kcal', domainId: 'nutrition', displayName: 'Calories',
    valueType: 'energy_kcal', canonicalUnit: 'kcal', dailyAggregation: 'sum', periodAggregation: 'avg',
    direction: 'target_band', missingPolicy: 'gap', displayPrecision: 0, correlatable: true,
  }),
  'nutrition.protein_g': def({
    slug: 'nutrition.protein_g', domainId: 'nutrition', displayName: 'Protein', valueType: 'mass_g',
    canonicalUnit: 'g', dailyAggregation: 'sum', periodAggregation: 'avg',
    direction: 'higher_better', missingPolicy: 'gap', displayPrecision: 0, correlatable: true,
  }),
  'sleep.duration_s': def({
    slug: 'sleep.duration_s', domainId: 'sleep', displayName: 'Sleep', valueType: 'duration_s',
    canonicalUnit: 's', dailyAggregation: 'sum', periodAggregation: 'avg',
    direction: 'target_band', missingPolicy: 'gap', displayPrecision: 1, correlatable: true,
  }),
  'learning.study_s': def({
    slug: 'learning.study_s', domainId: 'learning', displayName: 'Study', valueType: 'duration_s',
    canonicalUnit: 's', dailyAggregation: 'sum', periodAggregation: 'sum',
    direction: 'higher_better', missingPolicy: 'zero', displayPrecision: 1, correlatable: true,
  }),
  'wellbeing.focus': def({
    slug: 'wellbeing.focus', domainId: 'wellbeing', displayName: 'Focus', valueType: 'score',
    canonicalUnit: '1-10', dailyAggregation: 'avg', periodAggregation: 'avg',
    direction: 'higher_better', missingPolicy: 'gap', displayPrecision: 1, correlatable: true,
  }),
  'wellbeing.mood': def({
    slug: 'wellbeing.mood', domainId: 'wellbeing', displayName: 'Mood', valueType: 'score',
    canonicalUnit: '1-10', dailyAggregation: 'avg', periodAggregation: 'avg',
    direction: 'higher_better', missingPolicy: 'gap', displayPrecision: 1, correlatable: true,
  }),
  'finance.net_worth_minor': def({
    slug: 'finance.net_worth_minor', domainId: 'finance', displayName: 'Net worth',
    valueType: 'money_minor', canonicalUnit: 'AUD_minor', dailyAggregation: 'last',
    periodAggregation: 'last', direction: 'higher_better', missingPolicy: 'carry_forward',
    displayPrecision: 0, correlatable: true,
  }),
} as const;

export type MetricSlug = keyof typeof METRICS;

export const getMetric = (slug: string): MetricDefinition => {
  const m = METRICS[slug];
  if (!m) throw new Error(`Unknown metric: ${slug}`);
  return m;
};

export const metricsForDomain = (domainId: DomainId): readonly MetricDefinition[] =>
  Object.values(METRICS).filter((m) => m.domainId === domainId);

export const CORRELATABLE = Object.values(METRICS).filter((m) => m.correlatable);
