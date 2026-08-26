-- Work domain: normalised tables, projecting into the measurement spine.
-- Adding a domain is: tables + metrics + one projection function. Analytics,
-- goals, projections and correlations need no changes. See docs/03 §3.

create table public.clients (
  id                 uuid primary key,
  user_id            uuid not null references public.profiles(id) on delete cascade,
  name               text not null,
  default_rate_minor bigint check (default_rate_minor >= 0),
  currency           char(3),
  is_active          boolean not null default true,
  archived_at        timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create table public.projects (
  id          uuid primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  client_id   uuid references public.clients(id) on delete set null,
  name        text not null,
  rate_minor  bigint check (rate_minor >= 0),
  currency    char(3),
  status      text not null default 'active'
                check (status in ('active', 'paused', 'done', 'archived')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index projects_user_idx on public.projects (user_id, status);

create table public.work_sessions (
  id           uuid primary key,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  project_id   uuid references public.projects(id) on delete set null,
  started_at   timestamptz not null,
  ended_at     timestamptz not null,
  tz           text not null,
  local_date   date not null,
  duration_s   integer not null generated always as
                 (greatest(0, extract(epoch from (ended_at - started_at))::int)) stored,
  is_billable  boolean not null default false,
  is_deep_work boolean not null default false,
  is_meeting   boolean not null default false,
  -- Snapshot, because rates change and history must not be rewritten.
  rate_minor   bigint check (rate_minor >= 0),
  currency     char(3),
  note         text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz,
  constraint work_session_order check (ended_at >= started_at)
);

create index work_sessions_day_idx
  on public.work_sessions (user_id, local_date desc) where deleted_at is null;

do $$
declare t text;
begin
  foreach t in array array['clients', 'projects', 'work_sessions'] loop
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
    execute format(
      'create trigger %I before update on public.%I
         for each row execute function public.touch_updated_at()', t || '_touch', t);
  end loop;
end $$;

-- ------------------------------------------------------------- projection --

-- Upserts the analytically-interesting scalars for one work session into the
-- measurement spine. Idempotent via measurements_projection_uniq.
create or replace function public.project_work_session()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.work_sessions;
  v_income bigint;
begin
  v_row := coalesce(new, old);

  -- Remove any prior projection for this session, then re-derive it.
  delete from public.measurements
   where source_table = 'work_sessions' and source_id = v_row.id;

  if tg_op = 'DELETE' or v_row.deleted_at is not null then
    return null;
  end if;

  v_income := case
    when v_row.is_billable and v_row.rate_minor is not null
    then round(v_row.duration_s::numeric / 3600 * v_row.rate_minor)::bigint
    else 0
  end;

  insert into public.measurements
    (id, user_id, metric_id, local_date, occurred_at, tz, value,
     source, source_table, source_id)
  select
    extensions.gen_random_uuid(), v_row.user_id, md.id, v_row.local_date,
    v_row.started_at, v_row.tz, x.value, 'derived', 'work_sessions', v_row.id
  from (values
      ('work.hours_s',              v_row.duration_s::numeric),
      ('work.billable_s',           case when v_row.is_billable  then v_row.duration_s else 0 end::numeric),
      ('work.deep_work_s',          case when v_row.is_deep_work then v_row.duration_s else 0 end::numeric),
      ('work.meeting_s',            case when v_row.is_meeting   then v_row.duration_s else 0 end::numeric),
      ('work.income_accrued_minor', v_income::numeric)
    ) as x(slug, value)
  join public.metric_definitions md on md.slug = x.slug and md.user_id is null
  where x.value > 0 or x.slug = 'work.hours_s';

  return null;
end;
$$;

create trigger work_sessions_project
  after insert or update or delete on public.work_sessions
  for each row execute function public.project_work_session();
