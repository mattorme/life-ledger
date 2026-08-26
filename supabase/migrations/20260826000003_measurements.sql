-- The read spine and its incrementally maintained rollups.
-- See docs/03-data-model.md §8.

create type public.measurement_source as enum
  ('manual', 'timer', 'derived', 'imported', 'estimated');

create table public.measurements (
  id           uuid primary key,                       -- client-generated: idempotent upserts
  user_id      uuid not null references public.profiles(id) on delete cascade,
  metric_id    uuid not null references public.metric_definitions(id) on delete cascade,
  local_date   date        not null,
  occurred_at  timestamptz not null,
  tz           text        not null,
  value        numeric(20, 6) not null,
  source       public.measurement_source not null default 'manual',
  source_table text,
  source_id    uuid,
  external_id  text,
  is_estimated boolean not null default false,
  note         text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz
);

create index measurements_metric_day_idx
  on public.measurements (user_id, metric_id, local_date desc) where deleted_at is null;
create index measurements_day_idx
  on public.measurements (user_id, local_date desc) where deleted_at is null;

-- Makes the domain-to-spine projection idempotent: re-running upserts.
create unique index measurements_projection_uniq
  on public.measurements (source_table, source_id, metric_id)
  where source_id is not null and deleted_at is null;

-- Integration re-syncs cannot duplicate rows.
create unique index measurements_external_uniq
  on public.measurements (user_id, metric_id, external_id)
  where external_id is not null;

alter table public.measurements enable row level security;
alter table public.measurements force row level security;

create policy measurements_select on public.measurements
  for select to authenticated using ((select auth.uid()) = user_id);
create policy measurements_insert on public.measurements
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy measurements_update on public.measurements
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy measurements_delete on public.measurements
  for delete to authenticated using ((select auth.uid()) = user_id);

create trigger measurements_touch before update on public.measurements
  for each row execute function public.touch_updated_at();

-- ----------------------------------------------------------------- rollups --

create table public.daily_metric_rollups (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  metric_id  uuid not null references public.metric_definitions(id) on delete cascade,
  local_date date not null,
  total      numeric(20, 6) not null default 0,
  n          integer        not null default 0,
  mean       numeric(20, 6),
  min_value  numeric(20, 6),
  max_value  numeric(20, 6),
  last_value numeric(20, 6),
  updated_at timestamptz not null default now(),
  primary key (user_id, metric_id, local_date)
);

create index rollups_user_day_idx on public.daily_metric_rollups (user_id, local_date desc);

alter table public.daily_metric_rollups enable row level security;
alter table public.daily_metric_rollups force row level security;

-- Read-only to clients: rollups are derived, and are written only by the
-- trigger below (which runs as the invoker, so RLS still applies to its reads).
create policy rollups_select on public.daily_metric_rollups
  for select to authenticated using ((select auth.uid()) = user_id);

-- Recomputes exactly the (user, metric, day) keys that changed.
-- Statement-level with transition tables, so a 500-row import recomputes each
-- affected day once rather than 500 times. This is what a materialised view
-- cannot do: see docs/01-requirements-analysis.md R2.
create or replace function public.recompute_daily_rollups()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  with touched as (
    select user_id, metric_id, local_date from changed_rows
    group by user_id, metric_id, local_date
  ),
  recomputed as (
    select
      t.user_id, t.metric_id, t.local_date,
      coalesce(sum(m.value), 0)              as total,
      count(m.value)::int                    as n,
      avg(m.value)                           as mean,
      min(m.value)                           as min_value,
      max(m.value)                           as max_value,
      (array_agg(m.value order by m.occurred_at desc))[1] as last_value
    from touched t
    left join public.measurements m
      on m.user_id = t.user_id
     and m.metric_id = t.metric_id
     and m.local_date = t.local_date
     and m.deleted_at is null
    group by t.user_id, t.metric_id, t.local_date
  ),
  upserted as (
    insert into public.daily_metric_rollups as r
      (user_id, metric_id, local_date, total, n, mean, min_value, max_value, last_value, updated_at)
    select user_id, metric_id, local_date, total, n, mean, min_value, max_value, last_value, now()
    from recomputed where n > 0
    on conflict (user_id, metric_id, local_date) do update set
      total = excluded.total, n = excluded.n, mean = excluded.mean,
      min_value = excluded.min_value, max_value = excluded.max_value,
      last_value = excluded.last_value, updated_at = now()
    returning r.user_id, r.metric_id, r.local_date
  )
  -- A day whose last measurement was deleted must lose its rollup row too.
  delete from public.daily_metric_rollups r
  using recomputed c
  where c.n = 0
    and r.user_id = c.user_id and r.metric_id = c.metric_id and r.local_date = c.local_date;

  return null;
end;
$$;

create trigger measurements_rollup_insert
  after insert on public.measurements
  referencing new table as changed_rows
  for each statement execute function public.recompute_daily_rollups();

create trigger measurements_rollup_delete
  after delete on public.measurements
  referencing old table as changed_rows
  for each statement execute function public.recompute_daily_rollups();

-- An update can move a row between days (edited timestamp) or soft-delete it,
-- so BOTH the old and the new keys must be recomputed. Handled as two
-- statement triggers because a single one cannot union two transition tables.
create trigger measurements_rollup_update_new
  after update on public.measurements
  referencing new table as changed_rows
  for each statement execute function public.recompute_daily_rollups();

create trigger measurements_rollup_update_old
  after update on public.measurements
  referencing old table as changed_rows
  for each statement execute function public.recompute_daily_rollups();
