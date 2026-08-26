import { supabase } from '@/services/supabase/client';
import { fromPostgrest } from '@/lib/errors';
import { deviceTimeZone } from '@/lib/timezone';
import { toLocalDate, todayLocal, type LocalDate } from '@/lib/date';

const newId = (): string =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;

export type AccountKind =
  | 'cash' | 'savings' | 'investment' | 'superannuation' | 'property' | 'debt' | 'credit';

export interface Account {
  readonly id: string;
  readonly name: string;
  readonly kind: AccountKind;
  readonly currency: string;
  readonly isLiability: boolean;
  /** Most recent balance in minor units, or null if never recorded. */
  readonly latestMinor: number | null;
  readonly asOf: LocalDate | null;
}

export async function fetchAccounts(): Promise<readonly Account[]> {
  const { data, error } = await supabase
    .from('accounts')
    .select('id, name, kind, currency, is_liability, account_balances(amount_minor, as_of_date)')
    .eq('is_active', true)
    .order('created_at', { ascending: true });
  if (error) throw fromPostgrest(error);

  return (data ?? []).map((a) => {
    // Latest balance per account — an account's value is its most recent
    // snapshot, never the sum of its history.
    const balances = [...(a.account_balances ?? [])].sort((x, y) =>
      y.as_of_date.localeCompare(x.as_of_date),
    );
    const latest = balances[0];
    return {
      id: a.id,
      name: a.name,
      kind: a.kind as AccountKind,
      currency: a.currency,
      isLiability: a.is_liability,
      latestMinor: latest ? Number(latest.amount_minor) : null,
      asOf: latest?.as_of_date ?? null,
    };
  });
}

export interface CreateAccountInput {
  readonly name: string;
  readonly kind: AccountKind;
  readonly openingMinor: number;
}

export async function createAccount(userId: string, input: CreateAccountInput): Promise<string> {
  const id = newId();
  const { error } = await supabase.from('accounts').insert({
    id, user_id: userId, name: input.name, kind: input.kind, currency: 'AUD',
  });
  if (error) throw fromPostgrest(error);

  await recordBalance(userId, id, input.openingMinor);
  return id;
}

export async function recordBalance(
  userId: string,
  accountId: string,
  amountMinor: number,
  asOf: LocalDate = todayLocal(),
): Promise<void> {
  const { error } = await supabase.from('account_balances').upsert(
    { id: newId(), user_id: userId, account_id: accountId, as_of_date: asOf,
      amount_minor: amountMinor },
    { onConflict: 'account_id,as_of_date' },
  );
  if (error) throw fromPostgrest(error);
}

export interface TransactionInput {
  /** Signed minor units: negative is money out. */
  readonly amountMinor: number;
  readonly description: string;
  readonly accountId?: string | undefined;
  readonly categoryId?: string | undefined;
}

export async function logTransaction(userId: string, input: TransactionInput): Promise<string> {
  const id = newId();
  const now = new Date();
  const { error } = await supabase.from('transactions').insert({
    id,
    user_id: userId,
    account_id: input.accountId ?? null,
    category_id: input.categoryId ?? null,
    occurred_at: now.toISOString(),
    tz: deviceTimeZone(),
    local_date: toLocalDate(now),
    amount_minor: input.amountMinor,
    currency: 'AUD',
    fx_rate_to_base: 1,
    base_amount_minor: input.amountMinor,
    description: input.description,
  });
  if (error) throw fromPostgrest(error);
  return id;
}

export interface CashflowSummary {
  readonly incomeMinor: number;
  readonly expenseMinor: number;
  readonly netMinor: number;
  readonly savingsRate: number | null;
  readonly transactionCount: number;
}

export async function fetchCashflow(from: LocalDate, to: LocalDate): Promise<CashflowSummary> {
  const { data, error } = await supabase
    .from('transactions')
    .select('amount_minor')
    .gte('local_date', from)
    .lte('local_date', to)
    .is('deleted_at', null);
  if (error) throw fromPostgrest(error);

  let incomeMinor = 0;
  let expenseMinor = 0;
  for (const t of data ?? []) {
    const amount = Number(t.amount_minor);
    if (amount >= 0) incomeMinor += amount;
    else expenseMinor += -amount;
  }

  return {
    incomeMinor,
    expenseMinor,
    netMinor: incomeMinor - expenseMinor,
    // Null rather than a misleading zero when nothing came in.
    savingsRate: incomeMinor === 0 ? null : (incomeMinor - expenseMinor) / incomeMinor,
    transactionCount: data?.length ?? 0,
  };
}
