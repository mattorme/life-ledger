-- Sleep, learning and wellbeing. Small tables, same projection pattern.

create table public.sleep_sessions (
  id          uuid primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  bedtime     timestamptz not null,
  wake_time   timestamptz not null,
  tz          text not null,
  -- Assigned to the WAKE date, independent of the day-start offset, because
  -- that is what "last night's sleep" means. See docs/03 §6.
  local_date  date not null,
  duration_s  integer not null generated always as
                (greatest(0, extract(epoch from (wake_time - bedtime))::int)) stored,
  quality     smallint check (quality between 1 and 5),
  note        text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  constraint sleep_order check (wake_time >= bedtime)
);

create table public.subjects (
  id           uuid primary key,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  name         text not null,
  created_at   timestamptz not null default now()
);

create table public.study_sessions (
  id         uuid primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete set null,
  started_at timestamptz not null,
  ended_at   timestamptz not null,
  tz         text not null,
  local_date date not null,
  duration_s integer not null generated always as
               (greatest(0, extract(epoch from (ended_at - started_at))::int)) stored,
  pages      integer check (pages >= 0),
  note       text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint study_order check (ended_at >= started_at)
);

create table public.wellbeing_checkins (
  id          uuid primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  recorded_at timestamptz not null,
  tz          text not null,
  local_date  date not null,
  mood        smallint check (mood between 1 and 10),
  focus       smallint check (focus between 1 and 10),
  energy      smallint check (energy between 1 and 10),
  stress      smallint check (stress between 1 and 10),
  note        text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);

create index sleep_day_idx on public.sleep_sessions (user_id, local_date desc)
  where deleted_at is null;
create index study_day_idx on public.study_sessions (user_id, local_date desc)
  where deleted_at is null;
create index wellbeing_day_idx on public.wellbeing_checkins (user_id, local_date desc)
  where deleted_at is null;

do $$
declare t text;
begin
  foreach t in array array[
    'sleep_sessions', 'subjects', 'study_sessions', 'wellbeing_checkins'
  ] loop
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

-- ------------------------------------------------------------ projections --

create or replace function public.project_simple_session()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_user uuid;
  v_date date;
  v_at timestamptz;
  v_tz text;
  v_deleted timestamptz;
begin
  r := coalesce(new, old);
  v_user := r.user_id;
  v_date := r.local_date;
  v_tz := r.tz;
  v_deleted := r.deleted_at;

  delete from public.measurements
   where source_table = tg_table_name and source_id = r.id;

  if tg_op = 'DELETE' or v_deleted is not null then
    return null;
  end if;

  if tg_table_name = 'sleep_sessions' then
    v_at := r.wake_time;
    insert into public.measurements
      (id, user_id, metric_id, local_date, occurred_at, tz, value,
       source, source_table, source_id)
    values (extensions.gen_random_uuid(), v_user,
            public.system_metric_id('sleep.duration_s'),
            v_date, v_at, v_tz, r.duration_s::numeric, 'manual', tg_table_name, r.id);

  elsif tg_table_name = 'study_sessions' then
    v_at := r.started_at;
    insert into public.measurements
      (id, user_id, metric_id, local_date, occurred_at, tz, value,
       source, source_table, source_id)
    values (extensions.gen_random_uuid(), v_user,
            public.system_metric_id('learning.study_s'),
            v_date, v_at, v_tz, r.duration_s::numeric, 'manual', tg_table_name, r.id);

  elsif tg_table_name = 'wellbeing_checkins' then
    v_at := r.recorded_at;
    insert into public.measurements
      (id, user_id, metric_id, local_date, occurred_at, tz, value,
       source, source_table, source_id)
    select extensions.gen_random_uuid(), v_user, public.system_metric_id(x.slug),
           v_date, v_at, v_tz, x.value, 'manual', tg_table_name, r.id
    from (values
        ('wellbeing.mood',  r.mood::numeric),
        ('wellbeing.focus', r.focus::numeric)
      ) as x(slug, value)
    where x.value is not null;
  end if;

  return null;
end;
$$;

create trigger sleep_sessions_project
  after insert or update or delete on public.sleep_sessions
  for each row execute function public.project_simple_session();
create trigger study_sessions_project
  after insert or update or delete on public.study_sessions
  for each row execute function public.project_simple_session();
create trigger wellbeing_checkins_project
  after insert or update or delete on public.wellbeing_checkins
  for each row execute function public.project_simple_session();
