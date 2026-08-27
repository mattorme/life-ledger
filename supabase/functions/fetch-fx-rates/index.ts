/**
 * Daily foreign-exchange rate fetch.
 *
 * Rates are stored per day and never overwritten retroactively: a transaction
 * from March is valued at March's rate, so history does not move every time
 * the market does. See docs/03-data-model.md §7.
 */
import { createClient } from '@supabase/supabase-js';

const PROVIDER = 'frankfurter';
const ENDPOINT = 'https://api.frankfurter.dev/v1';
/** The currencies the app offers. Fetching more is wasted rows. */
const CURRENCIES = ['AUD', 'USD', 'EUR', 'GBP', 'NZD', 'CAD', 'JPY', 'SGD'] as const;

interface FrankfurterResponse {
  readonly base: string;
  readonly date: string;
  readonly rates: Record<string, number>;
}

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

  const rows: {
    base_currency: string; quote_currency: string; as_of_date: string;
    rate: number; source: string;
  }[] = [];
  const failures: string[] = [];

  for (const base of CURRENCIES) {
    const quotes = CURRENCIES.filter((c) => c !== base).join(',');
    try {
      const response = await fetch(`${ENDPOINT}/latest?base=${base}&symbols=${quotes}`);
      if (!response.ok) {
        failures.push(`${base}: HTTP ${response.status}`);
        continue;
      }
      const payload = (await response.json()) as FrankfurterResponse;

      for (const [quote, rate] of Object.entries(payload.rates)) {
        if (!Number.isFinite(rate) || rate <= 0) continue;
        rows.push({
          base_currency: base,
          quote_currency: quote,
          as_of_date: payload.date,
          rate,
          source: PROVIDER,
        });
      }
    } catch (error) {
      // A provider outage must not take the function down; report and continue.
      failures.push(`${base}: ${(error as Error).message}`);
    }
  }

  if (rows.length === 0) {
    return json({
      ok: false,
      error: { code: 'unexpected', message: 'No rates could be fetched.' },
      failures,
    }, 502);
  }

  const { error } = await supabase
    .from('fx_rates')
    .upsert(rows, { onConflict: 'base_currency,quote_currency,as_of_date' });

  if (error) {
    console.error('fx upsert failed', { code: error.code });
    return json({ ok: false, error: { code: 'unexpected', message: 'Could not store rates.' } }, 500);
  }

  return json({ ok: true, data: { stored: rows.length, failures } });
});

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
