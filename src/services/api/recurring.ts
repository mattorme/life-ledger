import { supabase } from '@/services/supabase/client';
import { AppError, fromPostgrest } from '@/lib/errors';
import type { Frequency } from '@/analytics/domain/recurrence';

const newId = (): string =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;

export interface RecurringRule {
  readonly id: string;
  readonly description: string;
  readonly amountMinor: number;
  readonly currency: string;
  readonly frequency: Frequency;
  readonly interval: number;
  readonly startDate: string;
  readonly endDate: string | null;
  readonly isActive: boolean;
}

export async function fetchRecurringRules(): Promise<readonly RecurringRule[]> {
  const { data, error } = await supabase
    .from('recurring_rules')
    .select('id, description, amount_minor, currency, frequency, interval, start_date, end_date, is_active')
    .order('created_at');
  if (error) throw fromPostgrest(error);

  return (data ?? []).map((r) => ({
    id: r.id,
    description: r.description,
    amountMinor: Number(r.amount_minor),
    currency: r.currency,
    frequency: r.frequency as Frequency,
    interval: r.interval,
    startDate: r.start_date,
    endDate: r.end_date,
    isActive: r.is_active,
  }));
}

export interface CreateRuleInput {
  readonly description: string;
  readonly amountMinor: number;
  readonly currency: string;
  readonly frequency: Frequency;
  readonly startDate: string;
  readonly accountId?: string | undefined;
}

export async function createRecurringRule(
  userId: string,
  input: CreateRuleInput,
): Promise<string> {
  const id = newId();
  const { error } = await supabase.from('recurring_rules').insert({
    id,
    user_id: userId,
    account_id: input.accountId ?? null,
    description: input.description,
    amount_minor: input.amountMinor,
    currency: input.currency,
    frequency: input.frequency,
    interval: 1,
    start_date: input.startDate,
  });
  if (error) throw fromPostgrest(error);
  return id;
}

export async function setRuleActive(id: string, isActive: boolean): Promise<void> {
  const { error } = await supabase
    .from('recurring_rules')
    .update({ is_active: isActive })
    .eq('id', id);
  if (error) throw fromPostgrest(error);
}

/** Generates concrete transactions from every active rule. */
export async function materialiseRecurring(): Promise<{ generated: number }> {
  const { data, error } = await supabase.functions.invoke('materialise-recurring', { body: {} });
  if (error) throw new AppError('unexpected', 'Could not generate transactions.', error);
  if (!data?.ok) {
    throw new AppError('unexpected', data?.error?.message ?? 'Generation failed.', data?.error);
  }
  return { generated: data.data.generated as number };
}

export interface FxRate {
  readonly quote: string;
  readonly rate: number;
  readonly asOf: string;
}

/** Latest rate for each quote currency against the user's base. */
export async function fetchFxRates(base: string): Promise<readonly FxRate[]> {
  const { data, error } = await supabase
    .from('fx_rates')
    .select('quote_currency, rate, as_of_date')
    .eq('base_currency', base)
    .order('as_of_date', { ascending: false })
    .limit(50);
  if (error) throw fromPostgrest(error);

  const latest = new Map<string, FxRate>();
  for (const row of data ?? []) {
    if (latest.has(row.quote_currency)) continue;
    latest.set(row.quote_currency, {
      quote: row.quote_currency,
      rate: Number(row.rate),
      asOf: row.as_of_date,
    });
  }
  return [...latest.values()].sort((a, b) => a.quote.localeCompare(b.quote));
}
