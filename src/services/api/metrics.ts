import { supabase } from '@/services/supabase/client';
import { AppError, fromPostgrest } from '@/lib/errors';
import type { DateRange } from '@/lib/date';
import type { DailyRollup, MetricDefinition } from '@/analytics/types';

/** PostgREST caps a response at `max_rows` (1000 by default). */
const PAGE_SIZE = 1000;
/** ~18 years of daily rows across every metric. A runaway loop stops here. */
const MAX_PAGES = 120;

/**
 * The only place metric data is read. UI never touches Supabase directly.
 * See docs/09-engineering-conventions.md §1.
 *
 * Paginated deliberately. PostgREST truncates at `max_rows` and returns
 * success — no error, no flag. With rows ordered by slug, that silently
 * dropped every metric alphabetically after the cut, so the dashboard showed
 * a confident zero for hours worked. Raising the server limit only moves the
 * cliff; paging is correct at any limit. See docs/08 §1 S3.
 */
export async function fetchMetricSeries(
  slugs: readonly string[],
  range: DateRange,
): Promise<readonly DailyRollup[]> {
  const rows: DailyRollup[] = [];

  for (let page = 0; page < MAX_PAGES; page++) {
    const from = page * PAGE_SIZE;
    const { data, error } = await supabase
      .rpc('get_metric_series', {
        p_slugs: [...slugs],
        p_from: range.from,
        p_to: range.to,
      })
      .range(from, from + PAGE_SIZE - 1);

    if (error) throw fromPostgrest(error);

    const batch = data ?? [];
    for (const row of batch) {
      rows.push({
        metricSlug: row.metric_slug,
        date: row.local_date,
        total: Number(row.total),
        n: row.n,
        mean: Number(row.mean ?? 0),
        min: Number(row.min_value ?? 0),
        max: Number(row.max_value ?? 0),
        last: Number(row.last_value ?? 0),
      });
    }

    // A short page is the last page.
    if (batch.length < PAGE_SIZE) return rows;
  }

  throw new AppError(
    'unexpected',
    'That is more history than we can load at once.',
    `fetchMetricSeries exceeded ${MAX_PAGES} pages`,
  );
}

export async function fetchMetricCatalogue(): Promise<readonly MetricDefinition[]> {
  const { data, error } = await supabase.rpc('get_metric_catalogue');
  if (error) throw fromPostgrest(error);

  return (data ?? []).map((row) => ({
    slug: row.slug,
    domainId: row.domain_id as MetricDefinition['domainId'],
    displayName: row.display_name,
    valueType: row.value_type as MetricDefinition['valueType'],
    canonicalUnit: row.canonical_unit,
    dailyAggregation: row.daily_aggregation as MetricDefinition['dailyAggregation'],
    periodAggregation: row.period_aggregation as MetricDefinition['periodAggregation'],
    direction: row.direction as MetricDefinition['direction'],
    missingPolicy: row.missing_policy as MetricDefinition['missingPolicy'],
    displayPrecision: row.display_precision,
    correlatable: row.correlatable,
  }));
}
