/**
 * Strava OAuth and activity sync.
 *
 * The client secret and the athlete's tokens never reach the device: the code
 * exchange, the refresh and the API calls all happen here, and tokens are
 * stored in Supabase Vault rather than in a user-readable table.
 * See docs/08-risks-security-scalability.md §2.2.
 */
import { createClient } from '@supabase/supabase-js';
import { normaliseActivities, stravaProvider } from '../_shared/strava.ts';

const STRAVA_TOKEN_URL = 'https://www.strava.com/oauth/token';
const STRAVA_API = 'https://www.strava.com/api/v3';
const PER_PAGE = 100;
const MAX_PAGES = 3;

type Action = 'exchange' | 'sync' | 'status';

Deno.serve(async (req: Request): Promise<Response> => {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return json({ ok: false, error: err('forbidden', 'Sign in first.') }, 401);

  const clientId = Deno.env.get('STRAVA_CLIENT_ID');
  const clientSecret = Deno.env.get('STRAVA_CLIENT_SECRET');

  let action: Action = 'status';
  let code = '';
  try {
    const body = await req.json();
    action = (body.action ?? 'status') as Action;
    code = String(body.code ?? '');
  } catch {
    return json({ ok: false, error: err('validation', 'Send a JSON body.') }, 400);
  }

  // Reported rather than assumed, so the UI can say why the button is off.
  if (action === 'status') {
    return json({ ok: true, data: { configured: Boolean(clientId && clientSecret), clientId: clientId ?? null } });
  }

  if (!clientId || !clientSecret) {
    return json({
      ok: false,
      error: err('unexpected', 'Strava is not configured. Set STRAVA_CLIENT_ID and STRAVA_CLIENT_SECRET.'),
    }, 503);
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_ANON_KEY') ?? '',
    { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } },
  );

  const { data: userResult } = await supabase.auth.getUser();
  const userId = userResult?.user?.id;
  if (!userId) return json({ ok: false, error: err('forbidden', 'Sign in first.') }, 401);

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  );

  if (action === 'exchange') {
    if (!code) return json({ ok: false, error: err('validation', 'No authorisation code.') }, 400);

    const response = await fetch(STRAVA_TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        grant_type: 'authorization_code',
      }),
    });

    if (!response.ok) {
      return json({ ok: false, error: err('validation', 'Strava rejected that authorisation.') }, 200);
    }

    const tokens = await response.json();
    await storeTokens(admin, userId, tokens);

    await supabase.from('integration_connections').upsert(
      {
        id: crypto.randomUUID(),
        user_id: userId,
        provider_id: 'strava',
        status: 'connected',
        // Athlete id only. No tokens, no scopes that could be replayed.
        config: { athlete_id: tokens.athlete?.id ?? null },
        last_error: null,
      },
      { onConflict: 'user_id,provider_id' },
    );

    return json({ ok: true, data: { connected: true } });
  }

  // ---- sync ----
  const accessToken = await currentAccessToken(admin, userId, clientId, clientSecret);
  if (!accessToken) {
    return json({ ok: false, error: err('forbidden', 'Connect Strava first.') }, 200);
  }

  const { data: metric } = await supabase
    .from('metric_definitions')
    .select('id')
    .eq('slug', 'fitness.cardio_distance_m')
    .is('user_id', null)
    .single();

  if (!metric) {
    return json({ ok: false, error: err('unexpected', 'Cardio tracking is not configured.') }, 500);
  }

  const activities: unknown[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const response = await fetch(
      `${STRAVA_API}/athlete/activities?per_page=${PER_PAGE}&page=${page}`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    if (response.status === 401) {
      return json({ ok: false, error: err('forbidden', 'Strava access expired. Reconnect.') }, 200);
    }
    if (response.status === 429) {
      return json({ ok: false, error: err('rate_limited', 'Strava rate limit reached.') }, 200);
    }
    if (!response.ok) break;

    const batch = (await response.json()) as unknown[];
    activities.push(...batch);
    if (batch.length < PER_PAGE) break;
  }

  const context = {
    userId,
    timeZone: 'UTC',
    knownMetricSlugs: new Set(['fitness.cardio_distance_m']),
  };

  const entries = [];
  for (const normalised of normaliseActivities(activities as never)) {
    const result = stravaProvider.normalise(normalised, context);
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
      console.error('strava upsert failed', { code: error.code });
      return json({ ok: false, error: err('unexpected', 'Could not store your activities.') }, 500);
    }
  }

  await supabase
    .from('integration_connections')
    .update({ last_synced_at: new Date().toISOString(), last_error: null })
    .eq('user_id', userId)
    .eq('provider_id', 'strava');

  return json({
    ok: true,
    data: { activitiesRead: activities.length, stored: entries.length },
  });
});

// deno-lint-ignore no-explicit-any
async function storeTokens(admin: any, userId: string, tokens: any): Promise<void> {
  // Vault, not a table: a leaked row must not be a usable Strava credential.
  await admin.rpc('vault_set_secret', {
    p_name: `strava:${userId}`,
    p_secret: JSON.stringify({
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expires_at: tokens.expires_at,
    }),
  });
}

// deno-lint-ignore no-explicit-any
async function currentAccessToken(
  admin: any, userId: string, clientId: string, clientSecret: string,
): Promise<string | null> {
  const { data } = await admin.rpc('vault_get_secret', { p_name: `strava:${userId}` });
  if (!data) return null;

  const tokens = JSON.parse(data);
  const expiresAt = Number(tokens.expires_at ?? 0);

  // Refresh a minute early rather than racing the expiry.
  if (expiresAt * 1000 > Date.now() + 60_000) return tokens.access_token;

  const response = await fetch(STRAVA_TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: tokens.refresh_token,
      grant_type: 'refresh_token',
    }),
  });
  if (!response.ok) return null;

  const refreshed = await response.json();
  await storeTokens(admin, userId, refreshed);
  return refreshed.access_token;
}

const err = (code: string, message: string) => ({ code, message });

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
