import { supabase } from '@/services/supabase/client';
import { fromPostgrest } from '@/lib/errors';

export interface CachedCorrelation {
  readonly metricA: string;
  readonly metricB: string;
  readonly lagDays: number;
  readonly n: number;
  readonly pearson: number | null;
  readonly spearman: number | null;
  readonly qValue: number | null;
  readonly isNotable: boolean;
  readonly windowStart: string;
  readonly windowEnd: string;
  readonly computedAt: string;
}

/** Reads the nightly cache. The client never computes the matrix itself. */
export async function fetchCorrelations(): Promise<readonly CachedCorrelation[]> {
  const { data, error } = await supabase
    .from('correlation_results')
    .select('*')
    .order('is_notable', { ascending: false })
    .order('n', { ascending: false })
    .limit(200);
  if (error) throw fromPostgrest(error);

  return (data ?? []).map((r) => ({
    metricA: r.metric_a,
    metricB: r.metric_b,
    lagDays: r.lag_days,
    n: r.n,
    pearson: r.pearson_r === null ? null : Number(r.pearson_r),
    spearman: r.spearman_rho === null ? null : Number(r.spearman_rho),
    qValue: r.q_value === null ? null : Number(r.q_value),
    isNotable: r.is_notable,
    windowStart: r.window_start,
    windowEnd: r.window_end,
    computedAt: r.computed_at,
  }));
}

export interface PairedDay {
  readonly date: string;
  readonly a: number | null;
  readonly b: number | null;
}

export async function fetchPairedSeries(
  metricA: string,
  metricB: string,
  from: string,
  to: string,
): Promise<readonly PairedDay[]> {
  const { data, error } = await supabase.rpc('get_paired_series', {
    p_metric_a: metricA,
    p_metric_b: metricB,
    p_from: from,
    p_to: to,
  });
  if (error) throw fromPostgrest(error);

  return (data ?? []).map((r) => ({
    date: r.local_date,
    a: r.value_a === null ? null : Number(r.value_a),
    b: r.value_b === null ? null : Number(r.value_b),
  }));
}
