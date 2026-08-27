-- Cardio metrics, supplied by Strava or entered by hand.

insert into public.metric_definitions
  (user_id, domain_id, slug, display_name, value_type, canonical_unit,
   daily_aggregation, period_aggregation, direction, missing_policy,
   display_precision, correlatable)
values
  (null, 'fitness', 'fitness.cardio_distance_m', 'Cardio distance', 'distance_m', 'm',
   'sum', 'sum', 'higher_better', 'zero', 0, true),
  (null, 'fitness', 'fitness.cardio_duration_s', 'Cardio time', 'duration_s', 's',
   'sum', 'sum', 'higher_better', 'zero', 1, true);
