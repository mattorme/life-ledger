-- Table-level privileges for the authenticated role.
--
-- RLS governs WHICH ROWS a user may touch; it does not grant access to the
-- table at all. Without these, every query fails with "permission denied"
-- before a policy is ever evaluated. Caught by supabase/tests/rls.test.sql.

grant usage on schema public to anon, authenticated;

-- Read-write: the user's own domain data.
grant select, insert, update, delete on
  public.clients,
  public.projects,
  public.work_sessions,
  public.workouts,
  public.workout_sets,
  public.meals,
  public.meal_items,
  public.foods,
  public.exercises,
  public.body_measurements,
  public.sleep_sessions,
  public.subjects,
  public.study_sessions,
  public.wellbeing_checkins,
  public.goals,
  public.goal_snapshots,
  public.measurements,
  public.metric_definitions
to authenticated;

-- Read-only: derived data and reference catalogues. Rollups are maintained by
-- triggers; a client must never write them directly.
grant select on
  public.daily_metric_rollups,
  public.domains,
  public.audit_log
to authenticated;

-- Profiles: readable and updatable, never inserted or deleted by the client —
-- creation is the auth.users trigger's job, deletion cascades from the account.
grant select, update on public.profiles to authenticated;

grant usage, select on all sequences in schema public to authenticated;

grant execute on function
  public.get_metric_series(text[], date, date),
  public.get_metric_catalogue()
to authenticated;

-- Anonymous gets nothing beyond schema usage: every screen is behind auth.

-- service_role bypasses RLS but still needs table privileges. It is used only
-- by Edge Functions and local tooling, never by the client, and the key never
-- appears in the app bundle. See docs/08 §2.2.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant all on all functions in schema public to service_role;
