/**
 * Nightly cross-domain correlation pass.
 *
 * Runs here rather than on demand because the matrix is O(metrics^2 x lags):
 * roughly 2,400 tests per user. It imports the same analytics code the client
 * uses — the formulas exist in exactly one place. See docs/04 §6, docs/08 S1.
 */
import { createClient } from '@supabase/supabase-js';
import { adjustFDR, correlate, isNotable, isStructuralPair } from '../_shared/stats/correlation.ts';
import type { Point } from '../_shared/types.ts';

const WINDOW_DAYS = 180;
const LAGS = [0, 1, 2] as const;
/** Hard cap per user, so one heavy account cannot starve the rest. */
const MAX_PAIRS_PER_USER = 400;

interface PairResult {
  user_id: string;
  metric_a: string;
  metric_b: string;
  lag_days: number;
  window_start: string;
  window_end: string;
  n: number;
  pearson_r: number | null;
  spearman_rho: number | null;
  p_value: number | null;
  q_value: number | null;
  is_notable: boolean;
}

Deno.serve(async (req: Request): Promise<Response> => {
  const secret = Deno.env.get('CRON_SECRET');
  if (secret && req.headers.get('x-cron-secret') !== secret) {
    return json({ ok: false, error: { code: 'forbidden', message: 'Not authorised' } }, 403);
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    // The one job that legitimately needs cross-user access. It iterates users
    // explicitly and returns no user data to the caller. See docs/08 §2.2.
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  );

  const to = new Date();
  const from = new Date(to.getTime() - WINDOW_DAYS * 86_400_000);
  const windowStart = from.toISOString().slice(0, 10);
  const windowEnd = to.toISOString().slice(0, 10);

  const { data: users, error: userError } = await supabase.from('profiles').select('id');
  if (userError) return json({ ok: false, error: { code: 'unexpected', message: 'Could not list users' } }, 500);

  const { data: metrics, error: metricError } = await supabase
    .from('metric_definitions')
    .select('slug')
    .is('user_id', null)
    .eq('correlatable', true);
  if (metricError) return json({ ok: false, error: { code: 'unexpected', message: 'Could not list metrics' } }, 500);

  const slugs = (metrics ?? []).map((m) => m.slug);
  let usersProcessed = 0;
  let rowsWritten = 0;

  for (const user of users ?? []) {
    const written = await processUser(supabase, user.id, slugs, windowStart, windowEnd);
    rowsWritten += written;
    usersProcessed += 1;
  }

  return json({ ok: true, data: { usersProcessed, rowsWritten, windowStart, windowEnd } });
});

async function processUser(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  userId: string,
  slugs: readonly string[],
  windowStart: string,
  windowEnd: string,
): Promise<number> {
  const { data: rollups } = await supabase
    .from('daily_metric_rollups')
    .select('metric_id, local_date, total, metric_definitions!inner(slug)')
    .eq('user_id', userId)
    .gte('local_date', windowStart)
    .lte('local_date', windowEnd);

  if (!rollups || rollups.length === 0) return 0;

  const byMetric = new Map<string, Point[]>();
  for (const row of rollups) {
    const slug = row.metric_definitions.slug as string;
    const list = byMetric.get(slug) ?? [];
    list.push({ date: row.local_date, value: Number(row.total), n: 1 });
    byMetric.set(slug, list);
  }
  for (const list of byMetric.values()) list.sort((a, b) => a.date.localeCompare(b.date));

  const present = slugs.filter((s) => (byMetric.get(s)?.length ?? 0) > 0);
  const results: PairResult[] = [];

  outer: for (const a of present) {
    for (const b of present) {
      if (a === b) continue;
      for (const lag of LAGS) {
        // A lagged pair is directional; a same-day pair is not, so only one
        // ordering of it is worth testing.
        if (lag === 0 && a > b) continue;
        if (results.length >= MAX_PAIRS_PER_USER) break outer;

        // Arithmetic relationships are not findings; skip them entirely
        // rather than storing rows nothing will ever surface.
        if (isStructuralPair(a, b)) continue;

        const result = correlate(byMetric.get(a) ?? [], byMetric.get(b) ?? [], lag);
        if (!result.sufficient) continue;

        results.push({
          user_id: userId,
          metric_a: a,
          metric_b: b,
          lag_days: lag,
          window_start: windowStart,
          window_end: windowEnd,
          n: result.n,
          pearson_r: result.pearson,
          spearman_rho: result.spearman,
          p_value: result.pValue,
          q_value: null,
          is_notable: false,
        });
      }
    }
  }

  if (results.length === 0) return 0;

  // FDR control across the whole family tested in this run — without it, ~120
  // spurious findings per user is the expected outcome.
  const qValues = adjustFDR(results.map((r) => r.p_value));
  results.forEach((r, i) => {
    r.q_value = qValues[i] ?? null;
    r.is_notable = isNotable(
      { n: r.n, pearson: r.pearson_r, spearman: r.spearman_rho, pValue: r.p_value,
        lagDays: r.lag_days, sufficient: true, needed: 0 },
      r.q_value,
      { a: r.metric_a, b: r.metric_b },
    );
  });

  await supabase.from('correlation_results').delete().eq('user_id', userId);
  const { error } = await supabase.from('correlation_results').insert(results);
  if (error) {
    console.error('correlation insert failed', { userId, code: error.code });
    return 0;
  }
  return results.length;
}

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
