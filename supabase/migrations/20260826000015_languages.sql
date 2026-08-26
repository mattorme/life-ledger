-- Languages. The one domain in the brief with no schema yet.
--
-- CEFR is stored as a self-assessment or an estimate, never as a computed
-- fact — see docs/05-projections-engine.md on why linear extrapolation of
-- study hours to a proficiency level would be motivating and wrong.

create type public.language_skill as enum
  ('listening', 'speaking', 'reading', 'writing', 'vocabulary', 'grammar');

create type public.cefr_level as enum ('A1', 'A2', 'B1', 'B2', 'C1', 'C2');

create table public.languages (
  id           uuid primary key,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  name         text not null,
  -- Where the learner started, so progress is measured from a baseline
  -- rather than from zero.
  starting_level public.cefr_level,
  target_level public.cefr_level,
  started_on   date not null default current_date,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (user_id, name)
);

create table public.language_sessions (
  id          uuid primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  language_id uuid not null references public.languages(id) on delete cascade,
  skill       public.language_skill not null,
  started_at  timestamptz not null,
  ended_at    timestamptz not null,
  tz          text not null,
  local_date  date not null,
  duration_s  integer not null generated always as
                (greatest(0, extract(epoch from (ended_at - started_at))::int)) stored,
  note        text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  constraint language_session_order check (ended_at >= started_at)
);

create index language_sessions_day_idx
  on public.language_sessions (user_id, local_date desc) where deleted_at is null;

create table public.vocabulary_snapshots (
  id          uuid primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  language_id uuid not null references public.languages(id) on delete cascade,
  as_of_date  date not null,
  known_words integer not null check (known_words >= 0),
  created_at  timestamptz not null default now(),
  unique (language_id, as_of_date)
);

create table public.proficiency_assessments (
  id          uuid primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  language_id uuid not null references public.languages(id) on delete cascade,
  as_of_date  date not null,
  level       public.cefr_level not null,
  -- 'self' is the user's own judgement; 'test' is an external result. Never
  -- 'computed' — the app does not award CEFR levels.
  source      text not null check (source in ('self', 'test')),
  note        text,
  created_at  timestamptz not null default now()
);

insert into public.metric_definitions
  (user_id, domain_id, slug, display_name, value_type, canonical_unit,
   daily_aggregation, period_aggregation, direction, missing_policy,
   display_precision, correlatable)
values
  (null, 'languages', 'languages.study_s', 'Language study', 'duration_s', 's',
   'sum', 'sum', 'higher_better', 'zero', 1, true),
  (null, 'languages', 'languages.vocabulary', 'Vocabulary', 'count', 'words',
   'last', 'last', 'higher_better', 'carry_forward', 0, true);

do $$
declare t text;
begin
  foreach t in array array[
    'languages', 'language_sessions', 'vocabulary_snapshots', 'proficiency_assessments'
  ] loop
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

create trigger languages_touch before update on public.languages
  for each row execute function public.touch_updated_at();
create trigger language_sessions_touch before update on public.language_sessions
  for each row execute function public.touch_updated_at();

create or replace function public.project_language_session()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare r public.language_sessions;
begin
  r := coalesce(new, old);

  delete from public.measurements
   where source_table = 'language_sessions' and source_id = r.id;

  if tg_op = 'DELETE' or r.deleted_at is not null then return null; end if;

  insert into public.measurements
    (id, user_id, metric_id, local_date, occurred_at, tz, value,
     source, source_table, source_id)
  values (extensions.gen_random_uuid(), r.user_id,
          public.system_metric_id('languages.study_s'),
          r.local_date, r.started_at, r.tz, r.duration_s::numeric,
          'manual', 'language_sessions', r.id);

  return null;
end;
$$;

create trigger language_sessions_project
  after insert or update or delete on public.language_sessions
  for each row execute function public.project_language_session();

create or replace function public.project_vocabulary()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.vocabulary_snapshots;
  v_tz text;
begin
  r := coalesce(new, old);
  select timezone into v_tz from public.profiles where id = r.user_id;

  delete from public.measurements
   where source_table = 'vocabulary_snapshots' and source_id = r.id;

  if tg_op = 'DELETE' then return null; end if;

  insert into public.measurements
    (id, user_id, metric_id, local_date, occurred_at, tz, value,
     source, source_table, source_id)
  values (extensions.gen_random_uuid(), r.user_id,
          public.system_metric_id('languages.vocabulary'),
          r.as_of_date,
          (r.as_of_date + time '12:00') at time zone coalesce(v_tz, 'UTC'),
          coalesce(v_tz, 'UTC'), r.known_words::numeric,
          'manual', 'vocabulary_snapshots', r.id);

  return null;
end;
$$;

create trigger vocabulary_snapshots_project
  after insert or update or delete on public.vocabulary_snapshots
  for each row execute function public.project_vocabulary();

grant select, insert, update, delete on
  public.languages, public.language_sessions,
  public.vocabulary_snapshots, public.proficiency_assessments
to authenticated;
grant all on public.languages, public.language_sessions,
  public.vocabulary_snapshots, public.proficiency_assessments to service_role;
