-- Metrics Apple Health can supply.

insert into public.metric_definitions
  (user_id, domain_id, slug, display_name, value_type, canonical_unit,
   daily_aggregation, period_aggregation, direction, missing_policy,
   display_precision, correlatable)
values
  (null, 'wellbeing', 'wellbeing.steps', 'Steps', 'count', 'steps',
   'sum', 'sum', 'higher_better', 'zero', 0, true),
  (null, 'fitness', 'fitness.active_energy_kcal', 'Active energy', 'energy_kcal', 'kcal',
   'sum', 'sum', 'higher_better', 'zero', 0, true);
