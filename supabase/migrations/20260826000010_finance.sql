-- Finance. Realised money only: this is the single source of truth for net
-- worth. work.income_accrued_minor is deliberately separate and never feeds
-- it. See docs/01-requirements-analysis.md R6.

create type public.account_kind as enum
  ('cash', 'savings', 'investment', 'superannuation', 'property', 'debt', 'credit');

create table public.accounts (
  id           uuid primary key,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  name         text not null,
  kind         public.account_kind not null,
  currency     char(3) not null default 'AUD',
  -- Debt and credit accounts hold negative balances; this keeps the sign
  -- convention explicit rather than implied by the kind.
  is_liability boolean not null generated always as (kind in ('debt', 'credit')) stored,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.account_balances (
  id          uuid primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  account_id  uuid not null references public.accounts(id) on delete cascade,
  as_of_date  date not null,
  amount_minor bigint not null,
  created_at  timestamptz not null default now(),
  unique (account_id, as_of_date)
);

create index account_balances_lookup
  on public.account_balances (user_id, account_id, as_of_date desc);

create table public.transaction_categories (
  id        uuid primary key,
  user_id   uuid references public.profiles(id) on delete cascade,   -- NULL = system
  name      text not null,
  direction text not null check (direction in ('income', 'expense', 'transfer')),
  constraint category_name_unique unique nulls not distinct (user_id, name)
);

create table public.transactions (
  id           uuid primary key,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  account_id   uuid references public.accounts(id) on delete set null,
  category_id  uuid references public.transaction_categories(id) on delete set null,
  occurred_at  timestamptz not null,
  tz           text not null,
  local_date   date not null,
  -- Signed minor units: negative is money out. Never a float.
  amount_minor bigint not null,
  currency     char(3) not null default 'AUD',
  fx_rate_to_base numeric(20, 10) not null default 1,
  base_amount_minor bigint not null,
  description  text,
  is_recurring boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz
);

create index transactions_day_idx
  on public.transactions (user_id, local_date desc) where deleted_at is null;

insert into public.transaction_categories (id, user_id, name, direction) values
  (gen_random_uuid(), null, 'Salary',        'income'),
  (gen_random_uuid(), null, 'Freelance',     'income'),
  (gen_random_uuid(), null, 'Investment',    'income'),
  (gen_random_uuid(), null, 'Housing',       'expense'),
  (gen_random_uuid(), null, 'Groceries',     'expense'),
  (gen_random_uuid(), null, 'Transport',     'expense'),
  (gen_random_uuid(), null, 'Utilities',     'expense'),
  (gen_random_uuid(), null, 'Health',        'expense'),
  (gen_random_uuid(), null, 'Discretionary', 'expense'),
  (gen_random_uuid(), null, 'Transfer',      'transfer');

do $$
declare t text;
begin
  foreach t in array array['accounts', 'account_balances', 'transactions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('create policy %I on public.%I for select to authenticated
       using ((select auth.uid()) = user_id)', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated
       with check ((select auth.uid()) = user_id)', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated
       using ((select auth.uid()) = user_id)
       with check ((select auth.uid()) = user_id)', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated
       using ((select auth.uid()) = user_id)', t || '_delete', t);
  end loop;
end $$;

alter table public.transaction_categories enable row level security;
alter table public.transaction_categories force row level security;
create policy categories_select on public.transaction_categories
  for select to authenticated using (user_id is null or user_id = (select auth.uid()));
create policy categories_insert on public.transaction_categories
  for insert to authenticated with check (user_id = (select auth.uid()));

create trigger accounts_touch before update on public.accounts
  for each row execute function public.touch_updated_at();
create trigger transactions_touch before update on public.transactions
  for each row execute function public.touch_updated_at();

-- ------------------------------------------------------------ projections --

-- Net worth is the sum of each account's most recent balance on or before a
-- day — not the sum of all balance rows, which would multiply-count history.
create or replace function public.project_net_worth(p_user_id uuid, p_from date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_metric uuid := public.system_metric_id('finance.net_worth_minor');
  v_tz text;
begin
  select timezone into v_tz from public.profiles where id = p_user_id;

  delete from public.measurements
   where user_id = p_user_id and metric_id = v_metric and local_date >= p_from;

  insert into public.measurements
    (id, user_id, metric_id, local_date, occurred_at, tz, value, source,
     source_table, source_id)
  select
    extensions.gen_random_uuid(), p_user_id, v_metric, d.as_of_date,
    (d.as_of_date + time '12:00') at time zone coalesce(v_tz, 'UTC'),
    coalesce(v_tz, 'UTC'), d.net_worth, 'derived', 'account_balances', null
  from (
    select
      dates.as_of_date,
      sum(
        (select b.amount_minor
           from public.account_balances b
          where b.account_id = a.id and b.as_of_date <= dates.as_of_date
          order by b.as_of_date desc
          limit 1)
      ) as net_worth
    from (
      select distinct as_of_date
        from public.account_balances
       where user_id = p_user_id and as_of_date >= p_from
    ) dates
    cross join public.accounts a
    where a.user_id = p_user_id and a.is_active
    group by dates.as_of_date
  ) d
  where d.net_worth is not null;
end;
$$;

create or replace function public.on_balance_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare r public.account_balances;
begin
  r := coalesce(new, old);
  perform public.project_net_worth(r.user_id, r.as_of_date);
  return null;
end;
$$;

create trigger account_balances_project
  after insert or update or delete on public.account_balances
  for each row execute function public.on_balance_change();

grant select, insert, update, delete on
  public.accounts, public.account_balances, public.transactions,
  public.transaction_categories
to authenticated;
grant all on public.accounts, public.account_balances, public.transactions,
  public.transaction_categories to service_role;
