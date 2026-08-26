-- Cached cross-domain results and the deterministic insight tier.
-- The correlation matrix is O(m^2 x lags) and never runs on demand.
-- See docs/04-analytics-engine.md §6 and docs/08 §1 S1.

create table public.correlation_results (
  user_id      uuid not null references public.profiles(id) on delete cascade,
  metric_a     text not null,
  metric_b     text not null,
  lag_days     smallint not null default 0,
  window_start date not null,
  window_end   date not null,
  n            integer not null,
  pearson_r    numeric(6, 5),
  spearman_rho numeric(6, 5),
  p_value      numeric(12, 11),
  q_value      numeric(12, 11),        -- Benjamini-Hochberg adjusted
  is_notable   boolean not null default false,
  computed_at  timestamptz not null default now(),
  primary key (user_id, metric_a, metric_b, lag_days)
);

create index correlation_notable_idx
  on public.correlation_results (user_id, is_notable, computed_at desc);

create type public.insight_provenance as enum
  ('raw', 'derived', 'trend', 'correlation', 'projection', 'goal', 'ai_interpretation');

create table public.insights (
  id           uuid primary key,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  -- Surfaced in the UI on every card, so an AI sentence can never carry the
  -- same authority as a measured total.
  provenance   public.insight_provenance not null,
  title        text not null,
  body         text not null,
  supporting   jsonb not null default '{}'::jsonb,
  domain_ids   text[] not null default '{}',
  valid_from   date not null,
  valid_to     date,
  dismissed_at timestamptz,
  created_at   timestamptz not null default now()
);

create index insights_active_idx
  on public.insights (user_id, valid_from desc) where dismissed_at is null;

create table public.ai_conversations (
  id         uuid primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  title      text,
  created_at timestamptz not null default now()
);

create table public.ai_messages (
  id              uuid primary key,
  user_id         uuid not null references public.profiles(id) on delete cascade,
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  role            text not null check (role in ('user', 'assistant')),
  content         text not null,
  -- The exact analytics payload the model was given, so any figure it stated
  -- can be audited afterwards. See docs/08 §2.4.
  analytics_payload jsonb,
  model           text,
  created_at      timestamptz not null default now()
);

create index ai_messages_conversation_idx
  on public.ai_messages (conversation_id, created_at);

do $$
declare t text;
begin
  foreach t in array array[
    'correlation_results', 'insights', 'ai_conversations', 'ai_messages'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('create policy %I on public.%I for select to authenticated
       using ((select auth.uid()) = user_id)', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated
       with check ((select auth.uid()) = user_id)', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated
       using ((select auth.uid()) = user_id)
       with check ((select auth.uid()) = user_id)', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated
       using ((select auth.uid()) = user_id)', t || '_delete', t);
  end loop;
end $$;

grant select, insert, update, delete on
  public.correlation_results, public.insights,
  public.ai_conversations, public.ai_messages
to authenticated;
grant all on public.correlation_results, public.insights,
  public.ai_conversations, public.ai_messages to service_role;

-- Paired daily values for two metrics, with nulls preserved so the TypeScript
-- side applies the missing-data rules rather than SQL silently dropping them.
create or replace function public.get_paired_series(
  p_metric_a text,
  p_metric_b text,
  p_from date,
  p_to date
)
returns table (local_date date, value_a numeric, value_b numeric)
language sql
stable
security invoker
set search_path = ''
as $$
  with days as (
    select generate_series(p_from, p_to, interval '1 day')::date as d
  )
  select
    days.d,
    (select r.total from public.daily_metric_rollups r
       join public.metric_definitions m on m.id = r.metric_id
      where m.slug = p_metric_a and r.local_date = days.d),
    (select r.total from public.daily_metric_rollups r
       join public.metric_definitions m on m.id = r.metric_id
      where m.slug = p_metric_b and r.local_date = days.d)
  from days
  order by days.d;
$$;

grant execute on function public.get_paired_series(text, text, date, date) to authenticated;
