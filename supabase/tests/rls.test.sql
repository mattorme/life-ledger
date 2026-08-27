-- Proves tenant isolation is enforced by the database, not the client.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(36);

-- ------------------------------------------------------------------ setup --

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at)
values
  ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'a@example.com', 'x', now(), now(), now()),
  ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'b@example.com', 'x', now(), now(), now());

-- The auth.users trigger should have created both profiles.
select is(
  (select count(*)::int from public.profiles
    where id in ('11111111-1111-1111-1111-111111111111',
                 '22222222-2222-2222-2222-222222222222')),
  2,
  'a profile is provisioned automatically for every new auth user'
);

-- Seed one work session for each user, as that user.
set local role postgres;
insert into public.work_sessions
  (id, user_id, started_at, ended_at, tz, local_date, is_billable, is_deep_work, rate_minor, currency)
values
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
   '2026-08-20T09:00:00Z', '2026-08-20T12:00:00Z', 'Australia/Melbourne', '2026-08-20',
   true, true, 15000, 'AUD'),
  ('bbbbbbbb-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222',
   '2026-08-20T09:00:00Z', '2026-08-20T11:00:00Z', 'Australia/Melbourne', '2026-08-20',
   false, false, null, null);

-- ------------------------------------------------------- projection + rollup --

select is(
  (select count(*)::int from public.measurements
    where source_table = 'work_sessions'
      and source_id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  4,
  'a billable deep-work session projects hours, billable, deep work and income'
);

-- A zero-valued metric is deliberately not stored: for a metric whose missing
-- policy is 'zero', absence already means zero, so a row would cost storage
-- and say nothing.
select is(
  (select count(*)::int from public.measurements m
     join public.metric_definitions md on md.id = m.metric_id
    where m.source_id = 'aaaaaaaa-0000-0000-0000-000000000001'
      and md.slug = 'work.meeting_s'),
  0,
  'a zero-valued metric is not projected'
);

select is(
  (select r.total from public.daily_metric_rollups r
     join public.metric_definitions m on m.id = r.metric_id
    where r.user_id = '11111111-1111-1111-1111-111111111111'
      and m.slug = 'work.hours_s' and r.local_date = '2026-08-20'),
  10800::numeric(20,6),
  'the rollup reflects the projected duration'
);

select is(
  (select r.total from public.daily_metric_rollups r
     join public.metric_definitions m on m.id = r.metric_id
    where r.user_id = '11111111-1111-1111-1111-111111111111'
      and m.slug = 'work.income_accrued_minor' and r.local_date = '2026-08-20'),
  45000::numeric(20,6),
  'accrued income is hours x rate, in integer minor units'
);

-- Idempotency: re-running the projection must not duplicate.
update public.work_sessions set note = 'edited'
 where id = 'aaaaaaaa-0000-0000-0000-000000000001';

select is(
  (select count(*)::int from public.measurements
    where source_table = 'work_sessions'
      and source_id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  4,
  're-projecting a session replaces rather than duplicates its measurements'
);

-- A soft delete must retract the rollup, not leave a ghost.
update public.work_sessions set deleted_at = now()
 where id = 'bbbbbbbb-0000-0000-0000-000000000001';

select is(
  (select count(*)::int from public.daily_metric_rollups r
     join public.metric_definitions m on m.id = r.metric_id
    where r.user_id = '22222222-2222-2222-2222-222222222222'
      and m.slug = 'work.hours_s'),
  0,
  'soft-deleting a session removes its rollup row'
);

-- ----------------------------------------------------------- tenant isolation --

set local role authenticated;
set local request.jwt.claims to
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

select is(
  (select count(*)::int from public.work_sessions),
  1,
  'user A sees only their own work sessions'
);

select is(
  (select count(*)::int from public.work_sessions
    where user_id = '22222222-2222-2222-2222-222222222222'),
  0,
  'user A cannot read user B rows even when naming them explicitly'
);

select is(
  (select count(*)::int from public.measurements
    where user_id = '22222222-2222-2222-2222-222222222222'),
  0,
  'user A cannot read user B measurements'
);

select is(
  (select count(*)::int from public.daily_metric_rollups
    where user_id = '22222222-2222-2222-2222-222222222222'),
  0,
  'user A cannot read user B rollups'
);

select is(
  (select count(*)::int from public.profiles),
  1,
  'user A sees only their own profile'
);

-- Writing on someone else's behalf must be refused.
select throws_ok(
  $$insert into public.work_sessions
      (id, user_id, started_at, ended_at, tz, local_date)
    values ('cccccccc-0000-0000-0000-000000000001',
            '22222222-2222-2222-2222-222222222222',
            '2026-08-21T09:00:00Z', '2026-08-21T10:00:00Z', 'UTC', '2026-08-21')$$,
  '42501',
  null,
  'user A cannot insert a row owned by user B'
);

select throws_ok(
  $$insert into public.measurements
      (id, user_id, metric_id, local_date, occurred_at, tz, value)
    select 'dddddddd-0000-0000-0000-000000000001',
           '22222222-2222-2222-2222-222222222222', id, '2026-08-21',
           now(), 'UTC', 1
      from public.metric_definitions where slug = 'work.hours_s' and user_id is null$$,
  '42501',
  null,
  'user A cannot write a measurement owned by user B'
);

-- Ownership cannot be reassigned by update: the WITH CHECK clause rejects it
-- outright rather than silently no-op'ing, which is the stronger behaviour.
select throws_ok(
  $$update public.work_sessions
       set user_id = '22222222-2222-2222-2222-222222222222'
     where id = 'aaaaaaaa-0000-0000-0000-000000000001'$$,
  '42501',
  null,
  'user A cannot reassign one of their rows to user B'
);

select is(
  (select count(*)::int from public.work_sessions
    where id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  1,
  'the row remains owned by user A after the rejected update'
);

-- Deleting another user's row must affect nothing.
delete from public.work_sessions
 where id = 'bbbbbbbb-0000-0000-0000-000000000001';

set local role postgres;
select is(
  (select count(*)::int from public.work_sessions
    where id = 'bbbbbbbb-0000-0000-0000-000000000001'),
  1,
  'user A cannot delete user B rows'
);

-- ------------------------------------------------------------ anonymous access --

set local role anon;
set local request.jwt.claims to '';

-- Anonymous is refused at the GRANT level, before RLS is even consulted —
-- the strongest form of denial. Every screen in this app is behind auth.
select throws_ok($$select count(*) from public.profiles$$, '42501', null,
                 'anonymous cannot read profiles');
select throws_ok($$select count(*) from public.measurements$$, '42501', null,
                 'anonymous cannot read measurements');
select throws_ok($$select count(*) from public.work_sessions$$, '42501', null,
                 'anonymous cannot read work sessions');
select throws_ok($$select count(*) from public.goals$$, '42501', null,
                 'anonymous cannot read goals');

-- --------------------------------------------------------------- shared data --

set local role authenticated;
set local request.jwt.claims to
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

select ok(
  (select count(*) from public.metric_definitions where user_id is null) >= 15,
  'system metrics are readable by any authenticated user'
);

select ok(
  (select count(*) from public.domains) = 8,
  'the domain catalogue is readable'
);

select ok(
  (select count(*) from public.exercises where user_id is null) >= 8,
  'the system exercise catalogue is readable'
);

-- ------------------------------------------------------- finance invariants --

-- Net worth is a plain sum of latest balances, which is only correct if
-- liabilities carry their own sign. A positive debt balance would be added to
-- net worth instead of subtracted.
insert into public.accounts (id, user_id, name, kind)
values ('ffffffff-0000-0000-0000-000000000001',
        '11111111-1111-1111-1111-111111111111', 'Test loan', 'debt');

select throws_ok(
  $$insert into public.account_balances (id, user_id, account_id, as_of_date, amount_minor)
    values ('ffffffff-0000-0000-0000-000000000002',
            '11111111-1111-1111-1111-111111111111',
            'ffffffff-0000-0000-0000-000000000001', '2026-08-01', 5000)$$,
  '23514',
  null,
  'a liability balance cannot be positive'
);

insert into public.account_balances (id, user_id, account_id, as_of_date, amount_minor)
values ('ffffffff-0000-0000-0000-000000000003',
        '11111111-1111-1111-1111-111111111111',
        'ffffffff-0000-0000-0000-000000000001', '2026-08-01', -5000);

select is(
  (select amount_minor from public.account_balances
    where id = 'ffffffff-0000-0000-0000-000000000003'),
  -5000::bigint,
  'a negative liability balance is accepted'
);

-- --------------------------------------------------------- import upserts --

-- ON CONFLICT cannot infer a PARTIAL unique index. Both the import key and
-- the recurrence key were partial, so every upsert against them failed with
-- 42P10 — the parsers were tested, the writes were not. These assert the
-- write path itself.
insert into public.measurements
  (id, user_id, metric_id, local_date, occurred_at, tz, value, source, external_id)
select 'a1111111-0000-0000-0000-000000000001',
       '11111111-1111-1111-1111-111111111111', id, '2026-08-01',
       '2026-08-01T12:00:00Z', 'UTC', 5, 'imported', 'test:import:2026-08-01'
  from public.metric_definitions where slug = 'work.hours_s' and user_id is null
on conflict (user_id, metric_id, external_id) do update set value = excluded.value;

insert into public.measurements
  (id, user_id, metric_id, local_date, occurred_at, tz, value, source, external_id)
select 'a1111111-0000-0000-0000-000000000002',
       '11111111-1111-1111-1111-111111111111', id, '2026-08-01',
       '2026-08-01T12:00:00Z', 'UTC', 9, 'imported', 'test:import:2026-08-01'
  from public.metric_definitions where slug = 'work.hours_s' and user_id is null
on conflict (user_id, metric_id, external_id) do update set value = excluded.value;

select is(
  (select count(*)::int from public.measurements
    where external_id = 'test:import:2026-08-01'),
  1,
  're-importing the same external id updates rather than duplicating'
);

select is(
  (select value from public.measurements where external_id = 'test:import:2026-08-01'),
  9::numeric(20,6),
  'the second import corrects the value'
);

-- ------------------------------------------------------------------ vault --

-- OAuth tokens are the one class of user data that must never sit in a
-- readable table: a leaked row would be a working credential on someone
-- else's service. Only service_role may reach them.
set local role authenticated;

select throws_ok(
  $$select public.vault_get_secret('anything')$$,
  '42501',
  null,
  'an authenticated user cannot read integration tokens'
);

select throws_ok(
  $$select public.vault_set_secret('anything', 'stolen')$$,
  '42501',
  null,
  'an authenticated user cannot write integration tokens'
);

set local role postgres;

-- ------------------------------------------------------- structural guarantees --

set local role postgres;

-- The guard against the most likely future mistake: adding a table and
-- forgetting RLS. See docs/08 §2.1.
select is(
  (select coalesce(string_agg(c.relname, ', ' order by c.relname), '')
     from pg_class c
     join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  '',
  'every table in public has row level security enabled'
);

select is(
  (select coalesce(string_agg(c.relname, ', ' order by c.relname), '')
     from pg_class c
     join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
      and not exists (select 1 from pg_policy p where p.polrelid = c.oid)),
  '',
  'every table with RLS enabled has at least one policy'
);

-- security definer functions must pin search_path or they are hijackable.
select is(
  (select coalesce(string_agg(p.proname, ', ' order by p.proname), '')
     from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
      and not exists (
        select 1 from unnest(coalesce(p.proconfig, '{}')) cfg
         where cfg like 'search_path=%')),
  '',
  'every security definer function pins its search_path'
);

-- The audit trigger is the 'data corrections' requirement: an edited goal
-- keeps its history. Asserted by exercising it, not by assuming a clean
-- database — the local instance carries seeded data.
insert into public.goals
  (id, user_id, kind, title, target_value, start_date, deadline)
values
  ('eeeeeeee-0000-0000-0000-000000000001',
   '11111111-1111-1111-1111-111111111111',
   'cumulative_total', 'Audited goal', 100, '2026-01-01', '2026-12-31');

update public.goals set target_value = 250
 where id = 'eeeeeeee-0000-0000-0000-000000000001';

select is(
  (select count(*)::int from public.audit_log
    where row_id = 'eeeeeeee-0000-0000-0000-000000000001'),
  2,
  'creating and editing a goal writes two audit rows'
);

select is(
  (select (before ->> 'target_value')::numeric from public.audit_log
    where row_id = 'eeeeeeee-0000-0000-0000-000000000001' and op = 'UPDATE'),
  100::numeric,
  'the audit log preserves the value before a correction'
);

select is(
  (select (after ->> 'target_value')::numeric from public.audit_log
    where row_id = 'eeeeeeee-0000-0000-0000-000000000001' and op = 'UPDATE'),
  250::numeric,
  'the audit log records the corrected value'
);

select * from finish();
rollback;
