-- Projection functions: domain rows -> measurement spine.
-- Each is idempotent (delete-then-insert against the projection unique index),
-- so a re-run or a replayed sync cannot duplicate. See docs/03 §3.

-- Shared helper: resolve a system metric id by slug.
create or replace function public.system_metric_id(p_slug text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.metric_definitions where slug = p_slug and user_id is null;
$$;

-- ---------------------------------------------------------------- fitness --

-- Volume is recomputed for the whole workout whenever any of its sets change,
-- because volume is a property of the session, not of one set.
create or replace function public.project_workout(p_workout_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.workouts;
  v_volume numeric;
begin
  select * into w from public.workouts where id = p_workout_id;

  delete from public.measurements
   where source_table = 'workouts' and source_id = p_workout_id;

  if w.id is null or w.deleted_at is not null then
    return;
  end if;

  -- Warm-ups excluded: they inflate volume without representing work.
  select coalesce(sum(reps::numeric * load_g::numeric), 0) into v_volume
    from public.workout_sets
   where workout_id = p_workout_id and not is_warmup
     and reps is not null and load_g is not null;

  insert into public.measurements
    (id, user_id, metric_id, local_date, occurred_at, tz, value,
     source, source_table, source_id)
  select
    extensions.gen_random_uuid(), w.user_id, public.system_metric_id(x.slug),
    w.local_date, w.started_at, w.tz, x.value, 'derived', 'workouts', w.id
  from (values
      ('fitness.workouts', 1::numeric),
      ('fitness.training_volume_g', v_volume)
    ) as x(slug, value)
  where x.value > 0;
end;
$$;

create or replace function public.on_workout_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.project_workout(coalesce(new.id, old.id));
  return null;
end;
$$;

create trigger workouts_project
  after insert or update or delete on public.workouts
  for each row execute function public.on_workout_change();

create or replace function public.on_workout_set_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.project_workout(coalesce(new.workout_id, old.workout_id));
  return null;
end;
$$;

create trigger workout_sets_project
  after insert or update or delete on public.workout_sets
  for each row execute function public.on_workout_set_change();

-- ------------------------------------------------------------------ body --

create or replace function public.project_body_measurement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare r public.body_measurements;
begin
  r := coalesce(new, old);

  delete from public.measurements
   where source_table = 'body_measurements' and source_id = r.id;

  if tg_op = 'DELETE' or r.deleted_at is not null or r.body_mass_g is null then
    return null;
  end if;

  insert into public.measurements
    (id, user_id, metric_id, local_date, occurred_at, tz, value,
     source, source_table, source_id)
  values (
    extensions.gen_random_uuid(), r.user_id,
    public.system_metric_id('fitness.body_mass_g'),
    r.local_date, r.measured_at, r.tz, r.body_mass_g::numeric,
    'manual', 'body_measurements', r.id
  );

  return null;
end;
$$;

create trigger body_measurements_project
  after insert or update or delete on public.body_measurements
  for each row execute function public.project_body_measurement();

-- ------------------------------------------------------------- nutrition --

-- Macros are derived from foods x quantity, never entered twice.
create or replace function public.project_meal(p_meal_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.meals;
  v_kcal numeric;
  v_protein numeric;
begin
  select * into m from public.meals where id = p_meal_id;

  delete from public.measurements
   where source_table = 'meals' and source_id = p_meal_id;

  if m.id is null or m.deleted_at is not null then
    return;
  end if;

  select
    coalesce(sum(f.energy_kcal * mi.quantity_g / 100), 0),
    coalesce(sum(f.protein_g   * mi.quantity_g / 100), 0)
  into v_kcal, v_protein
  from public.meal_items mi
  join public.foods f on f.id = mi.food_id
  where mi.meal_id = p_meal_id;

  insert into public.measurements
    (id, user_id, metric_id, local_date, occurred_at, tz, value,
     source, source_table, source_id)
  select
    extensions.gen_random_uuid(), m.user_id, public.system_metric_id(x.slug),
    m.local_date, m.eaten_at, m.tz, x.value, 'derived', 'meals', m.id
  from (values
      ('nutrition.energy_kcal', v_kcal),
      ('nutrition.protein_g',   v_protein)
    ) as x(slug, value)
  where x.value > 0;
end;
$$;

create or replace function public.on_meal_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.project_meal(coalesce(new.id, old.id));
  return null;
end;
$$;

create trigger meals_project
  after insert or update or delete on public.meals
  for each row execute function public.on_meal_change();

create or replace function public.on_meal_item_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.project_meal(coalesce(new.meal_id, old.meal_id));
  return null;
end;
$$;

create trigger meal_items_project
  after insert or update or delete on public.meal_items
  for each row execute function public.on_meal_item_change();
