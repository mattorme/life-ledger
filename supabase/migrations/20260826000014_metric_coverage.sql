-- Server-side aggregate of what a user actually has data for.
--
-- The analyst previously fetched every rollup row and grouped them in memory,
-- which PostgREST silently truncated at max_rows — it reported 3 metrics when
-- the user had 14. Aggregating here is both correct and far cheaper.

create or replace function public.get_metric_coverage()
returns table (
  metric_slug text,
  display_name text,
  canonical_unit text,
  logged_days integer,
  first_date date,
  last_date date
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    md.slug,
    md.display_name,
    md.canonical_unit,
    count(*)::int,
    min(r.local_date),
    max(r.local_date)
  from public.daily_metric_rollups r
  join public.metric_definitions md on md.id = r.metric_id
  group by md.slug, md.display_name, md.canonical_unit
  order by md.slug;
$$;

grant execute on function public.get_metric_coverage() to authenticated;
