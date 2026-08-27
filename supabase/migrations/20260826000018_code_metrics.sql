-- Coding activity, sourced from GitHub. The brief files coding under learning.

insert into public.metric_definitions
  (user_id, domain_id, slug, display_name, value_type, canonical_unit,
   daily_aggregation, period_aggregation, direction, missing_policy,
   display_precision, correlatable)
values
  (null, 'learning', 'learning.commits', 'Commits', 'count', 'commits',
   'sum', 'sum', 'higher_better', 'zero', 0, true);
