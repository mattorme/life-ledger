-- Goals, the narrowed audit log, and the read API.

create type public.goal_kind as enum
  ('cumulative_total', 'target_value', 'daily_average', 'streak', 'reduction');
create type public.goal_status as enum
  ('active', 'achieved', 'missed', 'paused', 'archived');

create table public.goals (
  id             uuid primary key,
  user_id        uuid not null references public.profiles(id) on delete cascade,
  metric_id      uuid references public.metric_definitions(id) on delete set null,
  domain_id      text references public.domains(id),
  kind           public.goal_kind not null,
  title          text not null,
  target_value   numeric(20, 6) not null,
  baseline_value numeric(20, 6) not null default 0,
  currency       char(3),
  start_date     date not null,
  deadline       date,
  window_kind    text not null default 'since_start'
                   check (window_kind in ('since_start', 'rolling_7', 'rolling_30',
                                          'calendar_week', 'calendar_month', 'calendar_year')),
  status         public.goal_status not null default 'active',
  achieved_at    timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint goal_dates check (deadline is null or deadline >= start_date)
);

create index goals_user_idx on public.goals (user_id, status);

-- The history of progress, which is not recoverable from the goal row alone.
create table public.goal_snapshots (
  goal_id               uuid not null references public.goals(id) on delete cascade,
  user_id               uuid not null references public.profiles(id) on delete cascade,
  as_of_date            date not null,
  current_value         numeric(20, 6) not null,
  progress_ratio        numeric(8, 6) not null,
  current_rate          numeric(20, 6),
  required_rate         numeric(20, 6),
  projected_completion  date,
  pace_status           text not null
                          check (pace_status in ('ahead', 'on_track', 'behind',
                                                 'at_risk', 'achieved')),
  created_at            timestamptz not null default now(),
  primary key (goal_id, as_of_date)
);

do $$
declare t text;
begin
  foreach t in array array['goals', 'goal_snapshots'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format(
      'create policy %I on public.%I for select to authenticated
         using ((select auth.uid()) = user_id)', t || '_select', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated
         with check ((select auth.uid()) = user_id)', t || '_insert', t);
    execute format(
      'create policy %I on public.%I for update to authenticated
         using ((select auth.uid()) = user_id)
         with check ((select auth.uid()) = user_id)', t || '_update', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated
         using ((select auth.uid()) = user_id)', t || '_delete', t);
  end loop;
end $$;

create trigger goals_touch before update on public.goals
  for each row execute function public.touch_updated_at();

-- ------------------------------------------------------------- audit log --

-- Deliberately narrow: money, commitments, and edited historical facts.
-- Attaching this to every table would double write volume to log a changed
-- workout note. See docs/09-engineering-conventions.md §2.
create table public.audit_log (
  id         bigserial primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  table_name text not null,
  row_id     uuid not null,
  op         text not null check (op in ('INSERT', 'UPDATE', 'DELETE')),
  before     jsonb,
  after      jsonb,
  at         timestamptz not null default now()
);

create index audit_log_row_idx on public.audit_log (user_id, table_name, row_id, at desc);

alter table public.audit_log enable row level security;
alter table public.audit_log force row level security;
create policy audit_log_select on public.audit_log
  for select to authenticated using ((select auth.uid()) = user_id);

create or replace function public.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare r record;
begin
  r := coalesce(new, old);
  insert into public.audit_log (user_id, table_name, row_id, op, before, after)
  values (
    r.user_id, tg_table_name, r.id, tg_op,
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('UPDATE', 'INSERT') then to_jsonb(new) end
  );
  return null;
end;
$$;

create trigger goals_audit after insert or update or delete on public.goals
  for each row execute function public.write_audit_log();
create trigger measurements_audit after update on public.measurements
  for each row execute function public.write_audit_log();

-- ------------------------------------------------------------- read API --

-- security invoker so RLS applies unchanged; the client never assembles a
-- dashboard from a dozen round trips. See docs/03 §14.
create or replace function public.get_metric_series(
  p_slugs text[],
  p_from date,
  p_to date
)
returns table (
  metric_slug text,
  local_date date,
  total numeric,
  n integer,
  mean numeric,
  min_value numeric,
  max_value numeric,
  last_value numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  select md.slug, r.local_date, r.total, r.n, r.mean, r.min_value, r.max_value, r.last_value
    from public.daily_metric_rollups r
    join public.metric_definitions md on md.id = r.metric_id
   where md.slug = any(p_slugs)
     and r.local_date between p_from and p_to
   order by md.slug, r.local_date;
$$;

create or replace function public.get_metric_catalogue()
returns table (
  slug text,
  domain_id text,
  display_name text,
  value_type public.metric_value_type,
  canonical_unit text,
  daily_aggregation public.metric_aggregation,
  period_aggregation public.metric_aggregation,
  direction public.metric_direction,
  missing_policy public.missing_policy,
  display_precision smallint,
  correlatable boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select slug, domain_id, display_name, value_type, canonical_unit,
         daily_aggregation, period_aggregation, direction, missing_policy,
         display_precision, correlatable
    from public.metric_definitions
   order by domain_id, slug;
$$;
