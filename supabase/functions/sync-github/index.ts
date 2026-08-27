/**
 * Pulls public GitHub activity into the measurement spine.
 *
 * Runs with the caller's JWT, so RLS scopes every write to them. Uses the
 * public events endpoint, which needs no credentials — private-repo activity
 * would need a token in Vault and is not implemented.
 */
import { createClient } from '@supabase/supabase-js';
import { githubProvider } from '../_shared/github.ts';

const GITHUB_API = 'https://api.github.com';
/** The API caps public activity at ~300 events over ~90 days. */
const PAGES = 3;
const PER_PAGE = 100;

Deno.serve(async (req: Request): Promise<Response> => {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return json({ ok: false, error: err('forbidden', 'Sign in first.') }, 401);

  let username = '';
  try {
    const body = await req.json();
    username = String(body.username ?? '').trim();
  } catch {
    return json({ ok: false, error: err('validation', 'Send a JSON body.') }, 400);
  }

  // Anything else would let a caller point this at an arbitrary URL.
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/.test(username)) {
    return json({ ok: false, error: err('validation', 'That is not a GitHub username.') }, 400);
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_ANON_KEY') ?? '',
    { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } },
  );

  const { data: userResult } = await supabase.auth.getUser();
  const userId = userResult?.user?.id;
  if (!userId) return json({ ok: false, error: err('forbidden', 'Sign in first.') }, 401);

  const { data: metric } = await supabase
    .from('metric_definitions')
    .select('id')
    .eq('slug', 'learning.pushes')
    .is('user_id', null)
    .single();

  if (!metric) {
    return json({ ok: false, error: err('unexpected', 'Push tracking is not configured.') }, 500);
  }

  const events: unknown[] = [];
  const token = Deno.env.get('GITHUB_TOKEN');

  for (let page = 1; page <= PAGES; page++) {
    const response = await fetch(
      `${GITHUB_API}/users/${username}/events/public?per_page=${PER_PAGE}&page=${page}`,
      {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'life-ledger',
          // Optional: raises the rate limit. Never required.
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      },
    );

    if (response.status === 404) {
      return json({ ok: false, error: err('not_found', `No GitHub user "${username}".`) }, 200);
    }
    if (response.status === 403) {
      return json({
        ok: false,
        error: err('rate_limited', 'GitHub rate limit reached. Try again in an hour.'),
      }, 200);
    }
    if (!response.ok) break;

    const batch = (await response.json()) as unknown[];
    events.push(...batch);
    if (batch.length < PER_PAGE) break;
  }

  const days = githubProvider.parse(JSON.stringify(events), {
    userId,
    timeZone: 'UTC',
    knownMetricSlugs: new Set(['learning.pushes']),
  });

  const entries = [];
  for (const day of days) {
    const result = githubProvider.normalise(day, {
      userId, timeZone: 'UTC', knownMetricSlugs: new Set(['learning.pushes']),
    });
    if (!('skipped' in result)) entries.push(result);
  }

  if (entries.length > 0) {
    const { error } = await supabase.from('measurements').upsert(
      entries.map((e) => ({
        id: crypto.randomUUID(),
        user_id: userId,
        metric_id: metric.id,
        local_date: e.localDate,
        occurred_at: e.occurredAt,
        tz: 'UTC',
        value: e.value,
        source: 'imported',
        external_id: e.externalId,
      })),
      { onConflict: 'user_id,metric_id,external_id' },
    );

    if (error) {
      console.error('github upsert failed', { code: error.code });
      return json({ ok: false, error: err('unexpected', 'Could not store your activity.') }, 500);
    }
  }

  await supabase.from('integration_connections').upsert(
    {
      id: crypto.randomUUID(),
      user_id: userId,
      provider_id: 'github',
      status: 'connected',
      config: { username },
      last_synced_at: new Date().toISOString(),
      last_error: null,
    },
    { onConflict: 'user_id,provider_id' },
  );

  return json({
    ok: true,
    data: {
      username,
      eventsRead: events.length,
      daysWithPushes: entries.length,
      totalPushes: entries.reduce((sum, e) => sum + e.value, 0),
      note: 'Public activity only, roughly the last 90 days.',
    },
  });
});

const err = (code: string, message: string) => ({ code, message });

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
