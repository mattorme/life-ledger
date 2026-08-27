-- Recurring transactions and foreign exchange.

create type public.recurrence_frequency as enum
  ('daily', 'weekly', 'fortnightly', 'monthly', 'quarterly', 'yearly');

create table public.recurring_rules (
  id            uuid primary key,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  account_id    uuid references public.accounts(id) on delete set null,
  category_id   uuid references public.transaction_categories(id) on delete set null,
  description   text not null,
  amount_minor  bigint not null,
  currency      char(3) not null default 'AUD',
  frequency     public.recurrence_frequency not null,
  interval      integer not null default 1 check (interval between 1 and 366),
  start_date    date not null,
  end_date      date,
  occurrence_count integer check (occurrence_count > 0),
  is_active     boolean not null default true,
  -- How far the materialiser has generated. Concrete instances exist up to
  -- here; nothing beyond it has been written.
  materialised_to date,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint recurrence_dates check (end_date is null or end_date >= start_date)
);

create index recurring_rules_active_idx on public.recurring_rules (user_id, is_active);

-- Links a generated transaction back to the rule that produced it, so
-- regenerating replaces rather than duplicates.
alter table public.transactions
  add column recurring_rule_id uuid references public.recurring_rules(id) on delete set null,
  add column recurrence_date date;

create unique index transactions_recurrence_uniq
  on public.transactions (recurring_rule_id, recurrence_date)
  where recurring_rule_id is not null and deleted_at is null;

-- ------------------------------------------------------------------- fx --

create table public.fx_rates (
  base_currency  char(3) not null,
  quote_currency char(3) not null,
  as_of_date     date not null,
  rate           numeric(20, 10) not null check (rate > 0),
  source         text not null default 'frankfurter',
  fetched_at     timestamptz not null default now(),
  primary key (base_currency, quote_currency, as_of_date)
);

create index fx_rates_lookup on public.fx_rates (base_currency, quote_currency, as_of_date desc);

-- Rates are public reference data, not user data: shared by everyone, written
-- only by the scheduled fetch.
alter table public.fx_rates enable row level security;
create policy fx_rates_read on public.fx_rates for select to authenticated using (true);

/**
 * The rate to use for a transaction on a given day.
 *
 * Always the latest rate ON OR BEFORE the date — never a later one. Using
 * today's rate to value a transaction from March would silently rewrite
 * history every time rates move.
 */
create or replace function public.fx_rate_on(
  p_base char(3),
  p_quote char(3),
  p_date date
)
returns numeric
language sql
stable
security invoker
set search_path = ''
as $$
  select case
    when p_base = p_quote then 1::numeric
    else (
      select r.rate from public.fx_rates r
       where r.base_currency = p_base and r.quote_currency = p_quote
         and r.as_of_date <= p_date
       order by r.as_of_date desc
       limit 1
    )
  end;
$$;

do $$
begin
  execute 'alter table public.recurring_rules enable row level security';
  execute 'alter table public.recurring_rules force row level security';
  execute 'create policy recurring_rules_select on public.recurring_rules
     for select to authenticated using ((select auth.uid()) = user_id)';
  execute 'create policy recurring_rules_insert on public.recurring_rules
     for insert to authenticated with check ((select auth.uid()) = user_id)';
  execute 'create policy recurring_rules_update on public.recurring_rules
     for update to authenticated using ((select auth.uid()) = user_id)
     with check ((select auth.uid()) = user_id)';
  execute 'create policy recurring_rules_delete on public.recurring_rules
     for delete to authenticated using ((select auth.uid()) = user_id)';
end $$;

create trigger recurring_rules_touch before update on public.recurring_rules
  for each row execute function public.touch_updated_at();

grant select, insert, update, delete on public.recurring_rules to authenticated;
grant select on public.fx_rates to authenticated;
grant all on public.recurring_rules, public.fx_rates to service_role;
grant execute on function public.fx_rate_on(char, char, date) to authenticated;
