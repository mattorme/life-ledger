-- Integration plumbing. Providers are added later; the seam is fixed now so
-- adding one is additive. See docs/02-architecture.md §8.

create type public.integration_status as enum ('connected', 'error', 'disconnected');

create table public.integration_connections (
  id             uuid primary key,
  user_id        uuid not null references public.profiles(id) on delete cascade,
  provider_id    text not null,
  status         public.integration_status not null default 'connected',
  -- Tokens live in Supabase Vault, never here. This table holds only what is
  -- safe for the owning user to read. See docs/08 §2.2.
  config         jsonb not null default '{}'::jsonb,
  last_synced_at timestamptz,
  last_error     text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (user_id, provider_id)
);

create table public.sync_runs (
  id            uuid primary key,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  connection_id uuid not null references public.integration_connections(id) on delete cascade,
  started_at    timestamptz not null default now(),
  finished_at   timestamptz,
  rows_fetched  integer not null default 0,
  rows_applied  integer not null default 0,
  rows_skipped  integer not null default 0,
  -- An integration that fails silently is worse than one that does not exist.
  error         text,
  created_at    timestamptz not null default now()
);

create index sync_runs_connection_idx on public.sync_runs (connection_id, started_at desc);

do $$
declare t text;
begin
  foreach t in array array['integration_connections', 'sync_runs'] loop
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

create trigger integration_connections_touch before update on public.integration_connections
  for each row execute function public.touch_updated_at();

grant select, insert, update, delete on
  public.integration_connections, public.sync_runs to authenticated;
grant all on public.integration_connections, public.sync_runs to service_role;
