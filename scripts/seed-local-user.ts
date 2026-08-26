/**
 * Loads the generated sample history into the LOCAL Supabase instance so the
 * app has something to analyse before real tracking begins.
 *
 * Local development only — it uses the service role key, which bypasses RLS.
 * Never run this against a hosted project.
 *
 *   npx tsx scripts/seed-local-user.ts
 */
import { createClient } from '@supabase/supabase-js';
import { generateSeed } from '../src/data/seed';
import { todayLocal } from '../src/lib/date';

const URL = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54341';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const EMAIL = process.env.SEED_EMAIL ?? 'demo@lifeledger.dev';
const PASSWORD = process.env.SEED_PASSWORD ?? 'demo-password-1234';

if (!SERVICE_KEY) {
  console.error('SUPABASE_SERVICE_ROLE_KEY is required. Get it from `npx supabase status`.');
  process.exit(1);
}
if (!URL.includes('127.0.0.1') && !URL.includes('localhost')) {
  console.error(`Refusing to seed a non-local project: ${URL}`);
  process.exit(1);
}

const admin = createClient(URL, SERVICE_KEY as string, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function ensureUser(): Promise<string> {
  const { data: created, error } = await admin.auth.admin.createUser({
    email: EMAIL,
    password: PASSWORD,
    email_confirm: true,
  });

  if (created?.user) return created.user.id;

  // Already exists: find them rather than failing.
  if (error && /already/i.test(error.message)) {
    const { data: list } = await admin.auth.admin.listUsers({ perPage: 200 });
    const existing = list?.users.find((u) => u.email === EMAIL);
    if (existing) return existing.id;
  }
  throw new Error(`Could not create or find ${EMAIL}: ${error?.message}`);
}

async function main(): Promise<void> {
  const userId = await ensureUser();
  console.log(`Seeding ${EMAIL} (${userId})`);

  const { data: metrics, error: metricError } = await admin
    .from('metric_definitions')
    .select('id, slug')
    .is('user_id', null);
  if (metricError) throw metricError;

  const idBySlug = new Map(metrics.map((m) => [m.slug, m.id]));

  // Clear any previous run so re-seeding is idempotent.
  await admin.from('measurements').delete().eq('user_id', userId);

  const seed = generateSeed(todayLocal());
  const rows = Object.entries(seed.rollups).flatMap(([slug, entries]) => {
    const metricId = idBySlug.get(slug);
    if (!metricId) {
      console.warn(`  skipping unknown metric ${slug}`);
      return [];
    }
    return entries.map((e) => ({
      id: crypto.randomUUID(),
      user_id: userId,
      metric_id: metricId,
      local_date: e.date,
      occurred_at: `${e.date}T12:00:00+10:00`,
      tz: 'Australia/Melbourne',
      value: e.total,
      source: 'imported' as const,
    }));
  });

  console.log(`  inserting ${rows.length} measurements`);

  // Batched so the statement-level rollup trigger recomputes each affected day
  // once per batch rather than once per row.
  const BATCH = 1000;
  for (let i = 0; i < rows.length; i += BATCH) {
    const { error } = await admin.from('measurements').insert(rows.slice(i, i + BATCH));
    if (error) throw error;
    process.stdout.write(`\r  ${Math.min(i + BATCH, rows.length)}/${rows.length}`);
  }

  // Accounts with weekly balance history, so net worth has a real shape
  // rather than a single point.
  await admin.from('accounts').delete().eq('user_id', userId);

  const accountSpecs: { name: string; kind: string; start: number; drift: number }[] = [
    { name: 'Everyday', kind: 'cash', start: 480_000, drift: 4_000 },
    { name: 'Savings', kind: 'savings', start: 2_650_000, drift: 34_000 },
    { name: 'Index fund', kind: 'investment', start: 1_180_000, drift: 46_000 },
    { name: 'Superannuation', kind: 'superannuation', start: 3_900_000, drift: 52_000 },
    { name: 'Car loan', kind: 'debt', start: -1_240_000, drift: 12_000 },
  ];

  const balanceRows: Record<string, unknown>[] = [];

  for (const spec of accountSpecs) {
    const accountId = crypto.randomUUID();
    const { error } = await admin.from('accounts').insert({
      id: accountId, user_id: userId, name: spec.name, kind: spec.kind, currency: 'AUD',
    });
    if (error) throw error;

    // Weekly snapshots across the same window as the metric history.
    let amount = spec.start;
    for (let week = 0; week < 78; week++) {
      const date = new Date(Date.parse(seed.from) + week * 7 * 86_400_000);
      if (date > new Date(Date.parse(seed.to))) break;
      balanceRows.push({
        id: crypto.randomUUID(),
        user_id: userId,
        account_id: accountId,
        as_of_date: date.toISOString().slice(0, 10),
        amount_minor: Math.round(amount),
      });
      amount += spec.drift * (0.6 + Math.random() * 0.8);
      // A debt pays down to zero and stops; it never becomes an asset.
      if (spec.kind === 'debt') amount = Math.min(0, amount);
    }
  }

  const { error: balanceError } = await admin.from('account_balances').insert(balanceRows);
  if (balanceError) throw balanceError;
  console.log(`  ${accountSpecs.length} accounts, ${balanceRows.length} balance snapshots`);

  // A few goals so the Goals screen has something to evaluate.
  const year = todayLocal().slice(0, 4);
  const goalSpecs = [
    ['Log 500 hours of deep work this year', 'work.deep_work_s', 'cumulative_total', 500 * 3600],
    ['Complete 150 workouts this year', 'fitness.workouts', 'cumulative_total', 150],
    ['Study 300 hours this year', 'learning.study_s', 'cumulative_total', 300 * 3600],
    ['Average 7.5 hours of sleep', 'sleep.duration_s', 'daily_average', 7.5 * 3600],
  ] as const;

  await admin.from('goals').delete().eq('user_id', userId);
  const { error: goalError } = await admin.from('goals').insert(
    goalSpecs.flatMap(([title, slug, kind, target]) => {
      const metricId = idBySlug.get(slug);
      if (!metricId) return [];
      return [{
        id: crypto.randomUUID(),
        user_id: userId,
        metric_id: metricId,
        kind,
        title,
        target_value: target,
        baseline_value: kind === 'daily_average' ? 6 * 3600 : 0,
        start_date: `${year}-01-01`,
        deadline: `${year}-12-31`,
      }];
    }),
  );
  if (goalError) throw goalError;
  console.log(`  ${goalSpecs.length} goals created`);

  const { count } = await admin
    .from('daily_metric_rollups')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId);

  console.log(`\n  ${count} rollup rows built by trigger`);
  console.log(`\nDone. Sign in with ${EMAIL} / ${PASSWORD}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
