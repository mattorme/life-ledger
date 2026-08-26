-- Foundation: extensions, profile, and the shared local-date helper.
-- See docs/03-data-model.md §4 and §6.

create extension if not exists "pgcrypto" with schema extensions;

-- ---------------------------------------------------------------- profiles --

create table public.profiles (
  id                       uuid primary key references auth.users(id) on delete cascade,
  display_name             text,
  timezone                 text     not null default 'Australia/Melbourne',
  day_start_offset_minutes int      not null default 0
                             check (day_start_offset_minutes between 0 and 720),
  week_starts_on           smallint not null default 1 check (week_starts_on between 0 and 6),
  base_currency            char(3)  not null default 'AUD',
  unit_system              text     not null default 'metric'
                             check (unit_system in ('metric', 'imperial')),
  locale                   text     not null default 'en-AU',
  theme_preference         text     not null default 'system'
                             check (theme_preference in ('system', 'light', 'dark')),
  enabled_domains          text[]   not null default '{}',
  onboarded_at             timestamptz,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);

comment on table public.profiles is
  'Presentation and bucketing settings. Never storage formats: changing '
  'unit_system or base_currency changes what is displayed, never what is stored.';

alter table public.profiles enable row level security;
alter table public.profiles force row level security;

-- (select auth.uid()) is evaluated once as an InitPlan rather than per row.
create policy profiles_select on public.profiles
  for select using ((select auth.uid()) = id);
create policy profiles_update on public.profiles
  for update using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- ------------------------------------------------------------- timestamps --

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------- profile provisioning --

-- A profile must always exist for an authenticated session, so it is created
-- by the database rather than by whichever client happens to sign in first.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer               -- must write to public.profiles as the owner
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ------------------------------------------------------------ local dates --

-- Frozen at write time so history never moves when a user travels or changes
-- their timezone setting. See docs/03-data-model.md §6.
create or replace function public.compute_local_date(
  p_at timestamptz,
  p_tz text,
  p_offset_minutes int default 0
)
returns date
language sql
immutable
set search_path = ''
as $$
  select ((p_at at time zone p_tz) - make_interval(mins => p_offset_minutes))::date;
$$;
