-- Metric registry. Adding a tracking domain registers here; every downstream
-- consumer works immediately. See docs/03-data-model.md §5.

create table public.domains (
  id           text primary key,
  display_name text not null,
  accent_token text not null,
  sort_order   smallint not null,
  is_optional  boolean not null default false
);

alter table public.domains enable row level security;
create policy domains_read on public.domains for select to authenticated using (true);

insert into public.domains (id, display_name, accent_token, sort_order, is_optional) values
  ('work',      'Work',      'domain-work',      1, false),
  ('finance',   'Finance',   'domain-finance',   2, false),
  ('fitness',   'Fitness',   'domain-fitness',   3, false),
  ('nutrition', 'Nutrition', 'domain-nutrition', 4, false),
  ('learning',  'Learning',  'domain-learning',  5, false),
  ('languages', 'Languages', 'domain-languages', 6, true),
  ('sleep',     'Sleep',     'domain-sleep',     7, false),
  ('wellbeing', 'Wellbeing', 'domain-wellbeing', 8, true);

create type public.metric_value_type as enum (
  'count', 'duration_s', 'distance_m', 'mass_g', 'volume_ml',
  'energy_kcal', 'money_minor', 'ratio', 'score'
);
create type public.metric_aggregation as enum ('sum', 'avg', 'last', 'max', 'min');
create type public.metric_direction as enum (
  'higher_better', 'lower_better', 'target_band', 'neutral'
);
create type public.missing_policy as enum ('zero', 'carry_forward', 'gap');

create table public.metric_definitions (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid references public.profiles(id) on delete cascade,  -- NULL = system
  domain_id           text not null references public.domains(id),
  slug                text not null,
  display_name        text not null,
  value_type          public.metric_value_type not null,
  canonical_unit      text not null,
  daily_aggregation   public.metric_aggregation not null,
  period_aggregation  public.metric_aggregation not null,
  direction           public.metric_direction not null default 'neutral',
  missing_policy      public.missing_policy not null default 'gap',
  display_precision   smallint not null default 0,
  correlatable        boolean not null default true,
  created_at          timestamptz not null default now(),
  constraint metric_slug_unique unique nulls not distinct (user_id, slug)
);

comment on column public.metric_definitions.period_aggregation is
  'How days collapse into a week or month. Body weight averages; hours sum. '
  'Without this separate from daily_aggregation, generic analytics will '
  'confidently sum body weights.';

create index metric_definitions_user_idx on public.metric_definitions (user_id);

alter table public.metric_definitions enable row level security;
alter table public.metric_definitions force row level security;

-- System metrics (user_id is null) are readable by everyone; user-defined ones
-- only by their owner.
create policy metric_definitions_select on public.metric_definitions
  for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));
create policy metric_definitions_insert on public.metric_definitions
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy metric_definitions_update on public.metric_definitions
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy metric_definitions_delete on public.metric_definitions
  for delete to authenticated using (user_id = (select auth.uid()));

insert into public.metric_definitions
  (user_id, domain_id, slug, display_name, value_type, canonical_unit,
   daily_aggregation, period_aggregation, direction, missing_policy,
   display_precision, correlatable)
values
  (null, 'work', 'work.hours_s', 'Hours worked', 'duration_s', 's',
   'sum', 'sum', 'neutral', 'zero', 1, true),
  (null, 'work', 'work.billable_s', 'Billable hours', 'duration_s', 's',
   'sum', 'sum', 'higher_better', 'zero', 1, true),
  (null, 'work', 'work.deep_work_s', 'Deep work', 'duration_s', 's',
   'sum', 'sum', 'higher_better', 'zero', 1, true),
  (null, 'work', 'work.meeting_s', 'Meetings', 'duration_s', 's',
   'sum', 'sum', 'lower_better', 'zero', 1, true),
  -- Accrued, never realised. Must not feed net worth: see docs/01 R6.
  (null, 'work', 'work.income_accrued_minor', 'Income accrued', 'money_minor', 'AUD_minor',
   'sum', 'sum', 'higher_better', 'zero', 0, true),
  (null, 'fitness', 'fitness.training_volume_g', 'Training volume', 'mass_g', 'g',
   'sum', 'sum', 'higher_better', 'zero', 0, true),
  (null, 'fitness', 'fitness.workouts', 'Workouts', 'count', 'count',
   'sum', 'sum', 'higher_better', 'zero', 0, true),
  (null, 'fitness', 'fitness.body_mass_g', 'Body weight', 'mass_g', 'g',
   'last', 'avg', 'target_band', 'carry_forward', 1, true),
  (null, 'nutrition', 'nutrition.energy_kcal', 'Calories', 'energy_kcal', 'kcal',
   'sum', 'avg', 'target_band', 'gap', 0, true),
  (null, 'nutrition', 'nutrition.protein_g', 'Protein', 'mass_g', 'g',
   'sum', 'avg', 'higher_better', 'gap', 0, true),
  (null, 'sleep', 'sleep.duration_s', 'Sleep', 'duration_s', 's',
   'sum', 'avg', 'target_band', 'gap', 1, true),
  (null, 'learning', 'learning.study_s', 'Study', 'duration_s', 's',
   'sum', 'sum', 'higher_better', 'zero', 1, true),
  (null, 'wellbeing', 'wellbeing.focus', 'Focus', 'score', '1-10',
   'avg', 'avg', 'higher_better', 'gap', 1, true),
  (null, 'wellbeing', 'wellbeing.mood', 'Mood', 'score', '1-10',
   'avg', 'avg', 'higher_better', 'gap', 1, true),
  (null, 'finance', 'finance.net_worth_minor', 'Net worth', 'money_minor', 'AUD_minor',
   'last', 'last', 'higher_better', 'carry_forward', 0, true);
