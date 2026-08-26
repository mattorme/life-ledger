-- Fitness and nutrition. Same pattern as work: normalised tables, one
-- projection function each. See docs/03-data-model.md §9.

-- ------------------------------------------------------------- exercises --

create table public.exercises (
  id                uuid primary key,
  user_id           uuid references public.profiles(id) on delete cascade,  -- NULL = system
  slug              text not null,
  display_name      text not null,
  modality          text not null
                      check (modality in ('strength', 'cardio', 'mobility', 'sport')),
  primary_muscle    text,
  secondary_muscles text[] not null default '{}',
  is_unilateral     boolean not null default false,
  created_at        timestamptz not null default now(),
  constraint exercise_slug_unique unique nulls not distinct (user_id, slug)
);

alter table public.exercises enable row level security;
alter table public.exercises force row level security;

create policy exercises_select on public.exercises
  for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));
create policy exercises_insert on public.exercises
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy exercises_update on public.exercises
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy exercises_delete on public.exercises
  for delete to authenticated using (user_id = (select auth.uid()));

insert into public.exercises (id, user_id, slug, display_name, modality, primary_muscle) values
  (gen_random_uuid(), null, 'back-squat',     'Back squat',     'strength', 'quadriceps'),
  (gen_random_uuid(), null, 'deadlift',       'Deadlift',       'strength', 'hamstrings'),
  (gen_random_uuid(), null, 'bench-press',    'Bench press',    'strength', 'chest'),
  (gen_random_uuid(), null, 'overhead-press', 'Overhead press', 'strength', 'shoulders'),
  (gen_random_uuid(), null, 'barbell-row',    'Barbell row',    'strength', 'back'),
  (gen_random_uuid(), null, 'pull-up',        'Pull-up',        'strength', 'back'),
  (gen_random_uuid(), null, 'run',            'Run',            'cardio',   null),
  (gen_random_uuid(), null, 'cycle',          'Cycle',          'cardio',   null);

-- -------------------------------------------------------------- workouts --

create table public.workouts (
  id               uuid primary key,
  user_id          uuid not null references public.profiles(id) on delete cascade,
  started_at       timestamptz not null,
  ended_at         timestamptz,
  tz               text not null,
  local_date       date not null,
  modality         text not null default 'strength',
  perceived_effort smallint check (perceived_effort between 1 and 10),
  note             text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz
);

create index workouts_day_idx
  on public.workouts (user_id, local_date desc) where deleted_at is null;

create table public.workout_sets (
  id          uuid primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  workout_id  uuid not null references public.workouts(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id),
  set_index   smallint not null,
  reps        smallint check (reps >= 0),
  load_g      bigint   check (load_g >= 0),   -- grams: integer, no float drift
  duration_s  integer  check (duration_s >= 0),
  distance_m  integer  check (distance_m >= 0),
  rpe         numeric(3, 1) check (rpe between 1 and 10),
  is_warmup   boolean not null default false,
  created_at  timestamptz not null default now(),
  unique (workout_id, exercise_id, set_index)
);

create index workout_sets_workout_idx on public.workout_sets (workout_id);

-- ------------------------------------------------------------- nutrition --

create table public.foods (
  id             uuid primary key,
  user_id        uuid references public.profiles(id) on delete cascade,
  name           text not null,
  brand          text,
  -- Per 100 g, so a portion is quantity_g / 100 * these. Macros are computed,
  -- never double-entered.
  energy_kcal    numeric(8, 2) not null check (energy_kcal >= 0),
  protein_g      numeric(8, 2) not null default 0 check (protein_g >= 0),
  carbohydrate_g numeric(8, 2) not null default 0 check (carbohydrate_g >= 0),
  fat_g          numeric(8, 2) not null default 0 check (fat_g >= 0),
  fibre_g        numeric(8, 2) not null default 0 check (fibre_g >= 0),
  created_at     timestamptz not null default now()
);

create table public.meals (
  id         uuid primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  eaten_at   timestamptz not null,
  tz         text not null,
  local_date date not null,
  slot       text not null default 'other'
               check (slot in ('breakfast', 'lunch', 'dinner', 'snack', 'other')),
  note       text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index meals_day_idx on public.meals (user_id, local_date desc) where deleted_at is null;

create table public.meal_items (
  id         uuid primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  meal_id    uuid not null references public.meals(id) on delete cascade,
  food_id    uuid not null references public.foods(id),
  quantity_g numeric(10, 2) not null check (quantity_g > 0),
  created_at timestamptz not null default now()
);

create index meal_items_meal_idx on public.meal_items (meal_id);

-- ------------------------------------------------------------------ body --

create table public.body_measurements (
  id            uuid primary key,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  measured_at   timestamptz not null,
  tz            text not null,
  local_date    date not null,
  body_mass_g   bigint check (body_mass_g > 0),
  body_fat_ratio numeric(5, 4) check (body_fat_ratio between 0 and 1),
  waist_mm      integer check (waist_mm > 0),
  chest_mm      integer check (chest_mm > 0),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz
);

create index body_measurements_day_idx
  on public.body_measurements (user_id, local_date desc) where deleted_at is null;

-- --------------------------------------------------------------- policies --

do $$
declare t text;
begin
  foreach t in array array[
    'workouts', 'workout_sets', 'foods', 'meals', 'meal_items', 'body_measurements'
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
  end loop;
end $$;

-- `foods` also exposes the shared system catalogue.
drop policy foods_select on public.foods;
create policy foods_select on public.foods
  for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));

create trigger workouts_touch before update on public.workouts
  for each row execute function public.touch_updated_at();
create trigger meals_touch before update on public.meals
  for each row execute function public.touch_updated_at();
create trigger body_measurements_touch before update on public.body_measurements
  for each row execute function public.touch_updated_at();
