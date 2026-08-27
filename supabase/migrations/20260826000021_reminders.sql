-- Reminder preferences.
--
-- Scheduling happens on the device with local notifications: no push service,
-- no device tokens, and nothing leaves the phone. This table exists so the
-- setting follows the account across devices.

create table public.reminders (
  id          uuid primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  label       text not null,
  -- Local wall-clock time in the user's own timezone, not UTC: "remind me at
  -- 9pm" means 9pm wherever they are, and must not shift when they travel.
  hour        smallint not null check (hour between 0 and 23),
  minute      smallint not null default 0 check (minute between 0 and 59),
  -- ISO weekdays the reminder fires on. Empty means every day.
  weekdays    smallint[] not null default '{}',
  is_enabled  boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index reminders_user_idx on public.reminders (user_id, is_enabled);

alter table public.reminders enable row level security;
alter table public.reminders force row level security;

create policy reminders_select on public.reminders
  for select to authenticated using ((select auth.uid()) = user_id);
create policy reminders_insert on public.reminders
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy reminders_update on public.reminders
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy reminders_delete on public.reminders
  for delete to authenticated using ((select auth.uid()) = user_id);

create trigger reminders_touch before update on public.reminders
  for each row execute function public.touch_updated_at();

grant select, insert, update, delete on public.reminders to authenticated;
grant all on public.reminders to service_role;
