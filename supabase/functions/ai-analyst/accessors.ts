/**
 * Tool implementations. Each runs with the CALLER'S JWT, so RLS applies
 * unchanged and a user can only ever reach their own rows.
 */
import { describe } from '../_shared/core/descriptive.ts';
import { normalise } from '../_shared/core/series.ts';
import type { DailyRollup, MetricDefinition } from '../_shared/types.ts';

// deno-lint-ignore no-explicit-any
type Db = any;

const clampDays = (days: number): number => Math.min(540, Math.max(7, Math.round(days)));

const isoDaysAgo = (days: number): string =>
  new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

const today = (): string => new Date().toISOString().slice(0, 10);

async function loadMetric(db: Db, slug: string): Promise<MetricDefinition | null> {
  const { data } = await db
    .from('metric_definitions')
    .select('slug, domain_id, display_name, value_type, canonical_unit, daily_aggregation, period_aggregation, direction, missing_policy, display_precision, correlatable')
    .eq('slug', slug)
    .is('user_id', null)
    .maybeSingle();

  if (!data) return null;
  return {
    slug: data.slug,
    domainId: data.domain_id,
    displayName: data.display_name,
    valueType: data.value_type,
    canonicalUnit: data.canonical_unit,
    dailyAggregation: data.daily_aggregation,
    periodAggregation: data.period_aggregation,
    direction: data.direction,
    missingPolicy: data.missing_policy,
    displayPrecision: data.display_precision,
    correlatable: data.correlatable,
  };
}

async function loadRollups(db: Db, slug: string, from: string, to: string): Promise<DailyRollup[]> {
  const { data } = await db
    .from('daily_metric_rollups')
    .select('local_date, total, n, mean, min_value, max_value, last_value, metric_definitions!inner(slug)')
    .eq('metric_definitions.slug', slug)
    .gte('local_date', from)
    .lte('local_date', to)
    .order('local_date');

  // deno-lint-ignore no-explicit-any
  return (data ?? []).map((r: any) => ({
    metricSlug: slug,
    date: r.local_date,
    total: Number(r.total),
    n: r.n,
    mean: Number(r.mean ?? 0),
    min: Number(r.min_value ?? 0),
    max: Number(r.max_value ?? 0),
    last: Number(r.last_value ?? 0),
  }));
}

export async function listMetrics(db: Db): Promise<unknown> {
  // Aggregated in SQL. Fetching every rollup row and grouping in memory hit
  // PostgREST's max_rows cap and silently reported a fraction of the metrics.
  const { data, error } = await db.rpc('get_metric_coverage');
  if (error) return { error: 'Could not read your metric list.' };

  return {
    // deno-lint-ignore no-explicit-any
    metrics: (data ?? []).map((r: any) => ({
      metric_slug: r.metric_slug,
      display_name: r.display_name,
      unit: r.canonical_unit,
      logged_days: r.logged_days,
      first_date: r.first_date,
      last_date: r.last_date,
    })),
  };
}

export async function getMetricSummary(db: Db, input: { metric_slug: string; days: number }): Promise<unknown> {
  const metric = await loadMetric(db, input.metric_slug);
  if (!metric) return { error: `No metric named "${input.metric_slug}".` };

  const days = clampDays(input.days);
  const range = { from: isoDaysAgo(days), to: today() };
  const rollups = await loadRollups(db, input.metric_slug, range.from, range.to);

  if (rollups.length === 0) {
    return { metric_slug: input.metric_slug, logged_days: 0, note: 'No data logged in this window.' };
  }

  const series = normalise(metric, rollups, range);
  const stats = describe(series);

  return {
    metric_slug: input.metric_slug,
    display_name: metric.displayName,
    unit: metric.canonicalUnit,
    window_days: days,
    // Days the user actually recorded something. For a metric whose missing
    // policy is 'zero', every day carries a value, so stats.n would report the
    // whole window and contradict the coverage figure beside it.
    logged_days: rollups.length,
    values_in_window: stats.n,
    coverage: Number(series.coverage.toFixed(3)),
    total: stats.total,
    mean: stats.mean,
    median: stats.median,
    min: stats.min,
    max: stats.max,
    standard_deviation: stats.stdDev,
  };
}

export async function comparePeriods(
  db: Db,
  input: { metric_slug: string; grain: string },
): Promise<unknown> {
  const metric = await loadMetric(db, input.metric_slug);
  if (!metric) return { error: `No metric named "${input.metric_slug}".` };

  const span = { week: 7, month: 30, quarter: 91, year: 365 }[input.grain] ?? 30;

  const current = { from: isoDaysAgo(span), to: today() };
  const previous = { from: isoDaysAgo(span * 2), to: isoDaysAgo(span + 1) };

  const currentRollups = await loadRollups(db, input.metric_slug, current.from, current.to);
  const previousRollups = await loadRollups(db, input.metric_slug, previous.from, previous.to);
  const currentLogged = currentRollups.length;
  const previousLogged = previousRollups.length;

  const currentSeries = normalise(metric, currentRollups, current);
  const previousSeries = normalise(metric, previousRollups, previous);
  const currentStats = describe(currentSeries);
  const previousStats = describe(previousSeries);

  const useTotal = metric.periodAggregation === 'sum';
  const a = useTotal ? currentStats.total : currentStats.mean;
  const b = useTotal ? previousStats.total : previousStats.mean;

  return {
    metric_slug: input.metric_slug,
    basis: useTotal ? 'period total' : 'daily mean',
    // Both windows are the same length, so this is like-for-like.
    current: { value: a, logged_days: currentLogged, coverage: Number(currentSeries.coverage.toFixed(3)) },
    previous: { value: b, logged_days: previousLogged, coverage: Number(previousSeries.coverage.toFixed(3)) },
    change: a !== null && b !== null ? a - b : null,
    percent_change: a !== null && b !== null && b !== 0 ? Number(((a - b) / Math.abs(b)).toFixed(4)) : null,
  };
}

export async function getCorrelations(db: Db, input: { notable_only: boolean }): Promise<unknown> {
  let query = db
    .from('correlation_results')
    .select('metric_a, metric_b, lag_days, n, pearson_r, spearman_rho, q_value, is_notable, window_start, window_end')
    .order('is_notable', { ascending: false })
    .limit(30);

  if (input.notable_only) query = query.eq('is_notable', true);

  const { data } = await query;
  return {
    caveat: 'Associations only. Something else may explain both. Never state these as cause.',
    // deno-lint-ignore no-explicit-any
    results: (data ?? []).map((r: any) => ({
      metric_a: r.metric_a,
      metric_b: r.metric_b,
      lag_days: r.lag_days,
      paired_days: r.n,
      pearson_r: r.pearson_r === null ? null : Number(r.pearson_r),
      q_value: r.q_value === null ? null : Number(r.q_value),
      is_notable: r.is_notable,
      window: `${r.window_start} to ${r.window_end}`,
    })),
  };
}

export async function getGoals(db: Db): Promise<unknown> {
  const { data } = await db
    .from('goals')
    .select('id, title, kind, target_value, baseline_value, start_date, deadline, metric_definitions(slug)')
    .eq('status', 'active');

  // deno-lint-ignore no-explicit-any
  const goals = (data ?? []) as any[];
  const enriched = [];

  for (const g of goals) {
    const slug = g.metric_definitions?.slug;
    if (!slug) continue;
    const metric = await loadMetric(db, slug);
    if (!metric) continue;

    const range = { from: g.start_date, to: today() };
    const stats = describe(normalise(metric, await loadRollups(db, slug, range.from, range.to), range));
    const currentValue = g.kind === 'daily_average' ? (stats.mean ?? 0) : stats.total;
    const target = Number(g.target_value);
    const baseline = Number(g.baseline_value);

    const elapsedDays = Math.max(
      1,
      Math.round((Date.parse(range.to) - Date.parse(range.from)) / 86_400_000) + 1,
    );
    const remainingDays = Math.max(
      0,
      Math.round((Date.parse(g.deadline) - Date.parse(range.to)) / 86_400_000),
    );

    enriched.push({
      title: g.title,
      metric_slug: slug,
      kind: g.kind,
      current_value: currentValue,
      target_value: target,
      progress_ratio: Number(
        Math.max(0, (currentValue - baseline) / Math.max(1, target - baseline)).toFixed(4),
      ),
      current_rate_per_day: Number(((currentValue - baseline) / elapsedDays).toFixed(4)),
      required_rate_per_day:
        remainingDays === 0 ? null : Number(((target - currentValue) / remainingDays).toFixed(4)),
      days_elapsed: elapsedDays,
      days_remaining: remainingDays,
      logged_days: stats.n,
    });
  }

  return { goals: enriched };
}
