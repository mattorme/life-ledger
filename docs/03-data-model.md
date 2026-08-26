# 03 — Data Model

PostgreSQL 15+ on Supabase. All SQL below is illustrative of the final migrations, not yet applied.

---

## 1. Design goals, in priority order

1. **Correctness of money, time and units** — errors here are silent and corrupt history.
2. **A new tracking domain must not require touching analytics.**
3. **Every read path is indexed for the query the UI actually makes.**
4. **RLS is the security boundary**, not the client.
5. **History is immutable in meaning** — corrections are recorded, not overwritten in place.

---

## 2. Layers

```
  L0  Identity        profiles
  L1  Registry        domains · metric_definitions
  L2  Write model     work_sessions · workouts · workout_sets · meals · meal_items
                      study_sessions · sleep_sessions · transactions · accounts
                      account_balances · body_measurements · wellbeing_checkins …
                             │ trigger: project_to_measurements()
                             ▼
  L3  Read spine      measurements                    ← the ONLY thing analytics reads
                             │ trigger: recompute_daily_rollup()
                             ▼
  L4  Rollups         daily_metric_rollups
  L5  Derived         goals · goal_snapshots · projections · correlation_results · insights
  L6  Operational     integration_connections · sync_runs · audit_log · ai_conversations
```

---

## 3. The central idea: rich write model, uniform read model

A workout is a genuinely relational thing: a session has exercises, which have sets, which have reps and
load. Flattening that into key/value pairs would be vandalism. But an analytics engine that must know about
`workout_sets` in order to compute a rolling average is an analytics engine that needs editing every time a
domain is added.

So: **domain tables model reality; a trigger projects the analytically-interesting scalars into
`measurements`.**

```
workout_sets (exercise, reps, load_g, rpe)
        │
        └── project_to_measurements() ──► measurements rows:
                fitness.training_volume_kg      = Σ reps × load
                fitness.working_sets            = count
                fitness.session_duration_s      = …
```

Adding a new category is then exactly four steps, none of which touch analytics, goals, projections,
correlations, the dashboard or the statistics workspace:

1. Create the domain table(s) with RLS.
2. Insert rows into `metric_definitions`.
3. Write one `project_to_measurements` trigger function.
4. Add a `src/features/<domain>/` slice for entry UI.

That is the requirement "extensible without redesigning the database", satisfied without EAV.

---

## 4. Identity and settings

```sql
create table public.profiles (
  id                        uuid primary key references auth.users(id) on delete cascade,
  display_name              text,
  timezone                  text    not null default 'Australia/Melbourne',   -- IANA
  day_start_offset_minutes  int     not null default 0 check (day_start_offset_minutes between 0 and 720),
  week_starts_on            smallint not null default 1,                      -- ISO: Monday
  base_currency             char(3) not null default 'AUD',
  unit_system               text    not null default 'metric'
                              check (unit_system in ('metric','imperial')),
  locale                    text    not null default 'en-AU',
  theme_preference          text    not null default 'system'
                              check (theme_preference in ('system','light','dark')),
  enabled_domains           text[]  not null default '{}',   -- optional modules the user opted into
  onboarded_at              timestamptz,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);
```

Created by an `after insert` trigger on `auth.users`, so a profile always exists for a session. Every
column here is a *presentation or bucketing* setting, never a storage format: changing `unit_system` or
`base_currency` changes what is displayed, never what is stored. `timezone` and
`day_start_offset_minutes` feed `compute_local_date` at write time only — changing them affects future
entries, not history. See [§6 Time](#6-time).

---

## 5. Registry

```sql
create table public.domains (
  id            text primary key,          -- 'work' | 'fitness' | 'finance' | …
  display_name  text not null,
  accent_token  text not null,             -- design-system colour key
  sort_order    smallint not null,
  is_optional   boolean not null default false   -- wellbeing/health are opt-in
);

create type metric_value_type  as enum ('count','duration_s','distance_m','mass_g','volume_ml',
                                        'energy_kcal','money_minor','ratio','score','boolean');
create type metric_aggregation as enum ('sum','avg','last','max','min','count_distinct');
create type metric_direction   as enum ('higher_better','lower_better','target_band','neutral');

create table public.metric_definitions (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid references public.profiles(id) on delete cascade,  -- NULL ⇒ system metric
  domain_id           text not null references public.domains(id),
  slug                text not null,                    -- 'work.deep_work_s'
  display_name        text not null,
  value_type          metric_value_type not null,
  canonical_unit      text not null,                    -- always SI / minor units
  default_aggregation metric_aggregation not null,      -- how to collapse a day
  period_aggregation  metric_aggregation not null,      -- how to collapse days into a week/month
  direction           metric_direction not null default 'neutral',
  display_precision   smallint not null default 0,
  correlatable        boolean not null default true,
  is_derived          boolean not null default false,   -- computed in TS, never stored raw
  created_at          timestamptz not null default now(),
  constraint metric_slug_unique unique nulls not distinct (user_id, slug)
);
```

`default_aggregation` vs `period_aggregation` is the subtlety that makes generic analytics correct:
body weight is `last` within a day but `avg` across a month; work hours are `sum` for both; resting heart
rate is `avg`/`avg`. Without both, a generic engine will confidently sum body weights.

System metrics ship in a migration (`user_id IS NULL`, visible to everyone via RLS); user-defined metrics
are the same table with a `user_id`, which is how custom tracking arrives later with no schema change.

---

## 6. Time

Three columns on every event, and they are not redundant:

| Column | Meaning | Used for |
|---|---|---|
| `occurred_at timestamptz` | the true instant, UTC | ordering, intra-day analysis, "time of day" patterns |
| `tz text` | IANA zone at the moment of entry | rendering history correctly after the user moves |
| `local_date date` | the day this belongs to | **the grain of every rollup, goal and correlation** |

`local_date` is computed **once, at write time**:

```sql
create or replace function public.compute_local_date(p_at timestamptz, p_tz text, p_offset_min int)
returns date language sql immutable as $$
  select (( p_at at time zone p_tz ) - make_interval(mins => p_offset_min))::date;
$$;
```

Why frozen rather than derived on read:

- Analytics becomes a plain `date` comparison — indexable, no per-row timezone conversion.
- A user flying to Tokyo does not retroactively move last month's workouts to a different day.
- The configurable `day_start_offset_minutes` (default 0; 240 is a common choice) makes a 01:30 session
  count against the previous day, which is what people mean.

Special cases:

- **Sleep sessions** span midnight and are always assigned to the **wake** date, independent of the offset.
- **Recurring items** (rent, a standing gym slot) are stored as a `recurrence_rules` row (RRULE-shaped) plus
  **materialised concrete instances** for the horizon in view. Analytics only ever sees concrete rows —
  no analytics code evaluates a recurrence rule. Editing a rule regenerates future instances only; past
  instances are historical fact.
- **All-day facts** (weight, a mood check-in) still get an `occurred_at`, set to the entry instant.

---

## 7. Money, units, and precision

- **Money is `bigint` minor units.** `amount_minor bigint NOT NULL`, `currency char(3) NOT NULL`.
  No floats, ever, anywhere in the stack. `src/lib/money.ts` is the only place arithmetic happens and it is
  exhaustively tested — including allocation/remainder distribution so split amounts sum exactly.
- Every money row also carries `fx_rate_to_base numeric(20,10)` and `base_amount_minor bigint`, snapshotted
  at entry. Rates change; a historical transaction's base-currency value must not.
- **Units are canonical SI in the database.** grams, metres, millilitres, seconds, kcal. `unit_system` on
  the profile drives conversion at the display boundary only. `src/lib/units.ts` owns every conversion and
  is round-trip tested.
- `measurements.value` is `numeric(20,6)` — wide enough for money in minor units and precise enough for
  ratios, with no binary-float rounding.
- **Percentages are stored as ratios (0–1)**, formatted at display. Mixing the two is the classic bug.

---

## 8. The read spine

```sql
create type measurement_source as enum ('manual','timer','derived','imported','estimated');

create table public.measurements (
  id            uuid primary key,                       -- client-generated UUIDv7
  user_id       uuid not null references public.profiles(id) on delete cascade,
  metric_id     uuid not null references public.metric_definitions(id) on delete cascade,
  local_date    date        not null,
  occurred_at   timestamptz not null,
  tz            text        not null,
  value         numeric(20,6) not null,
  source        measurement_source not null default 'manual',
  source_table  text,                                   -- 'workout_sets'
  source_id     uuid,                                   -- the originating domain row
  external_id   text,                                   -- integration idempotency key
  is_estimated  boolean not null default false,
  note          text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz
);

create index measurements_metric_day_idx
  on public.measurements (user_id, metric_id, local_date desc) where deleted_at is null;
create index measurements_day_idx
  on public.measurements (user_id, local_date desc) where deleted_at is null;
create unique index measurements_projection_uniq
  on public.measurements (source_table, source_id, metric_id)
  where source_id is not null and deleted_at is null;
create unique index measurements_external_uniq
  on public.measurements (user_id, metric_id, external_id) where external_id is not null;
```

The projection unique index is what makes the domain→spine trigger idempotent: re-running it upserts rather
than duplicating.

### Rollups instead of materialised views

```sql
create table public.daily_metric_rollups (
  user_id     uuid not null,
  metric_id   uuid not null,
  local_date  date not null,
  total       numeric(20,6) not null default 0,
  n           integer       not null default 0,
  mean        numeric(20,6),
  min_value   numeric(20,6),
  max_value   numeric(20,6),
  last_value  numeric(20,6),
  updated_at  timestamptz not null default now(),
  primary key (user_id, metric_id, local_date)
);
create index rollups_user_day_idx on public.daily_metric_rollups (user_id, local_date desc);
```

Maintained by a **statement-level** `AFTER INSERT OR UPDATE OR DELETE` trigger on `measurements` using
transition tables, so a 500-row bulk import recomputes each affected `(metric, day)` once rather than 500
times. Cost is O(days touched), not O(all rows) — which is precisely what `REFRESH MATERIALIZED VIEW`
cannot offer. See [R2](01-requirements-analysis.md#r2--materialised-views-are-the-wrong-tool-here).

Weekly/monthly/quarterly/yearly aggregates are computed **from** `daily_metric_rollups` on demand — a year
is 365 rows, which Postgres groups in under a millisecond. Only if a user's history exceeds ~5 years does a
`monthly_metric_rollups` table become worthwhile, and it is the same pattern one level up.

---

## 9. Domain tables (representative)

Shown in full for two domains to establish the pattern; the rest follow identically.

### Work

```sql
create table public.clients (
  id uuid primary key, user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null, default_rate_minor bigint, currency char(3),
  is_active boolean not null default true, archived_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.projects (
  id uuid primary key, user_id uuid not null references public.profiles(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  name text not null, rate_minor bigint, currency char(3),
  status text not null default 'active' check (status in ('active','paused','done','archived')),
  created_at timestamptz not null default now()
);

create table public.work_sessions (
  id uuid primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  started_at timestamptz not null,
  ended_at   timestamptz not null,
  tz text not null,
  local_date date not null,
  duration_s integer not null generated always as
    (greatest(0, extract(epoch from (ended_at - started_at))::int)) stored,
  is_billable boolean not null default false,
  is_deep_work boolean not null default false,
  is_meeting boolean not null default false,
  rate_minor bigint, currency char(3),           -- snapshot; rates change over time
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint work_session_order check (ended_at >= started_at)
);
create index work_sessions_day_idx on public.work_sessions (user_id, local_date desc)
  where deleted_at is null;
```

Projected metrics: `work.hours_s`, `work.billable_s`, `work.nonbillable_s`, `work.deep_work_s`,
`work.meeting_s`, `work.income_accrued_minor`, `work.sessions`.
`work.income_accrued_minor` is explicitly *accrued*, never realised — see
[R6](01-requirements-analysis.md#r6--income-is-modelled-twice).

### Fitness

```sql
create table public.exercises (                  -- shared catalogue + user additions
  id uuid primary key, user_id uuid references public.profiles(id) on delete cascade, -- NULL ⇒ system
  slug text not null, display_name text not null,
  modality text not null check (modality in ('strength','cardio','mobility','sport')),
  primary_muscle text, secondary_muscles text[],
  is_unilateral boolean not null default false,
  constraint exercise_slug_unique unique nulls not distinct (user_id, slug)
);

create table public.workouts (
  id uuid primary key, user_id uuid not null references public.profiles(id) on delete cascade,
  started_at timestamptz not null, ended_at timestamptz, tz text not null, local_date date not null,
  modality text not null default 'strength', note text, perceived_effort smallint
    check (perceived_effort between 1 and 10),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.workout_sets (
  id uuid primary key, user_id uuid not null references public.profiles(id) on delete cascade,
  workout_id uuid not null references public.workouts(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id),
  set_index smallint not null,
  reps smallint, load_g bigint,                  -- grams: integer, no float drift
  duration_s integer, distance_m integer,
  rpe numeric(3,1) check (rpe between 1 and 10),
  is_warmup boolean not null default false,
  unique (workout_id, exercise_id, set_index)
);
```

Projected metrics: `fitness.training_volume_g`, `fitness.working_sets`, `fitness.workout_duration_s`,
`fitness.cardio_distance_m`, plus per-muscle-group frequency. Estimated 1RM is **derived in TypeScript**
(Epley/Brzycki, selectable) and never stored as a measurement — it is a function of data, not an observation.

### The remaining domains, in one line each

| Domain | Tables | Notes |
|---|---|---|
| Finance | `accounts`, `transactions`, `account_balances`, `recurring_rules`, `holdings` | Balances are point-in-time snapshots; net worth is Σ latest balance per account. Transactions are signed minor units with a `category_id`. |
| Nutrition | `foods`, `meals`, `meal_items` | `foods` holds per-100g macros; `meal_items` holds `quantity_g`. Macros are computed, never double-entered. |
| Learning | `subjects`, `study_sessions`, `books`, `reading_sessions`, `certifications` | `study_sessions` is the spine; books/reading are a specialisation. |
| Languages | `languages`, `language_sessions`, `vocab_snapshots`, `proficiency_assessments` | `language_sessions.skill` ∈ listening/speaking/reading/writing/vocab/grammar. CEFR is a self-assessed *or* estimated field, always labelled. |
| Sleep | `sleep_sessions` | `bedtime`, `wake_time`, `quality 1–5`; `local_date` = wake date. |
| Wellbeing | `wellbeing_checkins` | Optional module. Mood/energy/stress/motivation/focus as 1–10 scores, plus steps/water/caffeine. Opt-in per metric. |
| Body | `body_measurements` | Weight in grams, circumferences in mm, body-fat as ratio. |

---

## 10. Goals

```sql
create type goal_kind   as enum ('cumulative_total','target_value','daily_average','streak','reduction');
create type goal_status as enum ('active','achieved','missed','paused','archived');

create table public.goals (
  id uuid primary key, user_id uuid not null references public.profiles(id) on delete cascade,
  metric_id uuid references public.metric_definitions(id) on delete set null,
  domain_id text references public.domains(id),
  kind goal_kind not null,
  title text not null,
  target_value numeric(20,6) not null,
  baseline_value numeric(20,6) not null default 0,   -- e.g. current net worth at goal creation
  currency char(3),
  start_date date not null,
  deadline date,
  window_kind text not null default 'since_start'
    check (window_kind in ('since_start','rolling_7','rolling_30','calendar_week',
                           'calendar_month','calendar_year')),
  status goal_status not null default 'active',
  achieved_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint goal_dates check (deadline is null or deadline >= start_date)
);

create table public.goal_snapshots (              -- one row per goal per day: the progress history
  goal_id uuid not null references public.goals(id) on delete cascade,
  user_id uuid not null,
  as_of_date date not null,
  current_value numeric(20,6) not null,
  progress_ratio numeric(8,6) not null,
  current_rate numeric(20,6),                     -- units/day achieved so far
  required_rate numeric(20,6),                    -- units/day needed to hit deadline
  projected_completion_date date,
  pace_status text not null check (pace_status in ('ahead','on_track','behind','at_risk','achieved')),
  primary key (goal_id, as_of_date)
);
```

`goal_snapshots` exists so the *history of progress* is itself queryable — "was I ahead in March?" — which
is not recoverable from the goal row alone. Written by a nightly job and on demand when a goal is viewed.

---

## 11. Derived-result tables

```sql
create table public.projections (
  id uuid primary key, user_id uuid not null, metric_id uuid, goal_id uuid,
  method text not null,                    -- 'linear' | 'ewma' | 'rate' | 'compound' | 'saturating'
  window_start date not null, window_end date not null,
  n_observations integer not null,
  params jsonb not null,                   -- slope, intercept, r2, residual_se, growth_rate…
  horizon jsonb not null,                  -- [{date, value, lower, upper}, …]
  confidence text not null check (confidence in ('insufficient','low','moderate','high')),
  caveats text[] not null default '{}',
  generated_at timestamptz not null default now(),
  inputs_fingerprint text not null         -- cache key; recompute only when inputs change
);

create table public.correlation_results (
  user_id uuid not null,
  metric_a uuid not null, metric_b uuid not null,
  lag_days smallint not null default 0,
  window_start date not null, window_end date not null,
  n integer not null,
  pearson_r numeric(6,5), spearman_rho numeric(6,5),
  p_value numeric(10,9), q_value numeric(10,9),   -- q = Benjamini–Hochberg adjusted
  is_notable boolean not null default false,
  computed_at timestamptz not null default now(),
  primary key (user_id, metric_a, metric_b, lag_days, window_start, window_end)
);

create type insight_provenance as enum
  ('raw','derived','trend','correlation','projection','goal','ai_interpretation');

create table public.insights (
  id uuid primary key, user_id uuid not null,
  provenance insight_provenance not null,     -- ← surfaced in the UI, always
  title text not null, body text not null,
  supporting jsonb not null,                  -- the exact numbers this claim rests on
  domain_ids text[] not null default '{}',
  valid_from date not null, valid_to date,
  dismissed_at timestamptz,
  created_at timestamptz not null default now()
);
```

`insight_provenance` is a schema-level answer to the brief's requirement to distinguish raw data,
correlation, trend, projection, goal and AI interpretation. Because it is an enum on the row, the UI cannot
accidentally present an AI sentence with the same authority as a measured total, and `supporting` means
every claim can be expanded into the numbers behind it.

---

## 12. Operational tables

- `integration_connections` — provider, status, scopes, `last_synced_at`; **tokens live in Supabase Vault,
  never in a user-readable table**.
- `sync_runs` — per-run record of rows fetched/applied/skipped, and errors. Integrations that fail silently
  are worse than integrations that do not exist.
- `audit_log` — generic trigger on all user-data tables: `(table_name, row_id, op, before jsonb,
  after jsonb, actor uuid, at timestamptz)`. This is the "data corrections" requirement: an edited entry
  keeps its correction history, and the UI can show "edited 3 Feb".
- `sync_mutations` — server-side dedupe of client mutation ids for the offline queue.
- `ai_conversations` / `ai_messages` — includes the exact analytics payload passed to the model, so any
  statement it made can be audited after the fact.

---

## 13. Row Level Security

Every table in `public` has RLS **enabled and forced**, with `user_id` as the tenancy key.

```sql
alter table public.measurements enable row level security;
alter table public.measurements force row level security;

create policy measurements_select on public.measurements
  for select using ((select auth.uid()) = user_id);
create policy measurements_insert on public.measurements
  for insert with check ((select auth.uid()) = user_id);
create policy measurements_update on public.measurements
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy measurements_delete on public.measurements
  for delete using ((select auth.uid()) = user_id);
```

Non-obvious details that are easy to get wrong and are therefore tested, not assumed:

1. **`(select auth.uid())`, not `auth.uid()`.** The subquery form is evaluated once as an InitPlan instead
   of per row — the difference is orders of magnitude on a 100k-row scan.
2. **Shared reference tables** (`domains`, system `metric_definitions`, system `exercises`) use
   `using (user_id is null or user_id = (select auth.uid()))`, read-only to users.
3. **Views must be `security_invoker = on`**, otherwise they execute as their owner and quietly bypass RLS.
   Every view carries it explicitly.
4. **Functions are `security invoker` by default and always `set search_path = ''`** with schema-qualified
   names, to defeat search-path hijacking. The few `security definer` functions are individually justified
   in a comment and take no user-supplied identifiers.
5. **`service_role` bypasses RLS entirely.** Edge Functions therefore call Postgres with the *user's* JWT,
   not the service key, unless a specific job genuinely needs cross-user access (only
   `compute-correlations` does, and it iterates users explicitly).
6. **Storage** objects are path-scoped: `progress-photos/{user_id}/…` with a policy matching the first path
   segment against `auth.uid()`.
7. **A migration test fails CI** if any table in `public` lacks RLS enabled or has zero policies. This is
   the guard against the most likely future mistake: adding a table and forgetting.

### RLS test plan (pgTAP, `supabase/tests/`)

For each table: user A can read/write own rows; user A **cannot** read, update or delete user B's rows;
anonymous can do nothing; a user cannot insert a row with someone else's `user_id`; a user cannot escalate
by updating `user_id` on an existing row. Plus: rollups stay consistent after insert, update, delete and
bulk import; `local_date` is stable when the profile timezone changes.

---

## 14. Read API surface

The client never assembles a dashboard from a dozen round trips.

- `get_dashboard_snapshot(p_date date)` → one `jsonb` payload: today, week-to-date, month-to-date, active
  goals, streaks, recent activity, notable changes.
- `get_metric_series(p_metric_ids uuid[], p_from date, p_to date, p_bucket text)` → bucketed rows,
  respecting each metric's `period_aggregation`.
- `get_period_comparison(p_metric_ids uuid[], p_period text, p_anchor date)` → current vs previous vs
  all-time average vs best.
- `get_paired_series(p_metric_a uuid, p_metric_b uuid, p_from date, p_to date, p_lag int)` → the input to
  correlation, with nulls preserved so the TypeScript side can apply missing-data rules rather than having
  them silently dropped by SQL.

All are `security invoker`, so RLS applies unchanged. All are typed end to end via generated types.

---

## 15. Missing data — an explicit policy, not an accident

Absence means different things per metric and the engine must not guess:

| Policy | Meaning | Example |
|---|---|---|
| `zero` | no entry ⇒ genuinely zero | work hours, calories logged |
| `carry_forward` | last value stands until changed | body weight, account balance |
| `gap` | unknown; excluded from averages and correlations | mood, sleep quality |

Declared per metric in `metric_definitions` (added as a column alongside the aggregations). Averages state
their denominator explicitly — "avg over 24 logged days of 30" — because "average sleep" over a month with
six unlogged nights is a different number depending on this choice, and the user deserves to know which.
