/**
 * Turns recurring rules into concrete transactions.
 *
 * Analytics never evaluates a recurrence rule — it only ever sees real rows.
 * This is the one place that bridges the two, using the same expansion the
 * client uses, imported rather than reimplemented in SQL.
 * See docs/03-data-model.md §6.
 */
import { createClient } from '@supabase/supabase-js';
import { expandRecurrence, type RecurrenceRule } from '../_shared/recurrence.ts';

/** How far ahead concrete instances are generated. */
const HORIZON_DAYS = 90;

Deno.serve(async (req: Request): Promise<Response> => {
  const secret = Deno.env.get('CRON_SECRET');
  if (secret && req.headers.get('x-cron-secret') !== secret) {
    return json({ ok: false, error: { code: 'forbidden', message: 'Not authorised' } }, 403);
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  );

  const today = new Date().toISOString().slice(0, 10);
  const horizon = new Date(Date.now() + HORIZON_DAYS * 86_400_000).toISOString().slice(0, 10);

  const { data: rules, error: rulesError } = await supabase
    .from('recurring_rules')
    .select('*')
    .eq('is_active', true);

  if (rulesError) {
    return json({ ok: false, error: { code: 'unexpected', message: 'Could not read rules.' } }, 500);
  }

  let generated = 0;
  const problems: string[] = [];

  for (const row of rules ?? []) {
    const rule: RecurrenceRule = {
      frequency: row.frequency,
      interval: row.interval,
      startDate: row.start_date,
      endDate: row.end_date,
      count: row.occurrence_count,
    };

    // Start from wherever we last generated, so a re-run is cheap. The unique
    // index on (rule, date) makes it idempotent regardless.
    const from = row.materialised_to ?? row.start_date;
    const dates = expandRecurrence(rule, { from, to: horizon });
    if (dates.length === 0) continue;

    const { error } = await supabase.from('transactions').upsert(
      dates.map((date) => ({
        id: crypto.randomUUID(),
        user_id: row.user_id,
        account_id: row.account_id,
        category_id: row.category_id,
        occurred_at: `${date}T12:00:00Z`,
        tz: 'UTC',
        local_date: date,
        amount_minor: row.amount_minor,
        currency: row.currency,
        fx_rate_to_base: 1,
        base_amount_minor: row.amount_minor,
        description: row.description,
        is_recurring: true,
        recurring_rule_id: row.id,
        recurrence_date: date,
      })),
      { onConflict: 'recurring_rule_id,recurrence_date', ignoreDuplicates: true },
    );

    if (error) {
      problems.push(`${row.description}: ${error.code ?? 'insert failed'}`);
      continue;
    }

    generated += dates.length;
    await supabase
      .from('recurring_rules')
      .update({ materialised_to: horizon })
      .eq('id', row.id);
  }

  return json({ ok: true, data: { rules: rules?.length ?? 0, generated, today, horizon, problems } });
});

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
