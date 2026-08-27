-- Vault wrappers for integration tokens.
--
-- OAuth tokens are the one class of user data that must not live in an
-- ordinary table: a leaked row would be a usable credential on someone else's
-- service. These are callable only by service_role, so only Edge Functions
-- can reach them — never a client, whatever its JWT says.

create extension if not exists supabase_vault with schema vault;

create or replace function public.vault_set_secret(p_name text, p_secret text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_id uuid;
begin
  select id into v_id from vault.secrets where name = p_name;

  if v_id is null then
    perform vault.create_secret(p_secret, p_name);
  else
    perform vault.update_secret(v_id, p_secret);
  end if;
end;
$$;

create or replace function public.vault_get_secret(p_name text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select decrypted_secret from vault.decrypted_secrets where name = p_name;
$$;

-- Nobody but service_role. Revoking from public and authenticated is the
-- point of the exercise.
revoke all on function public.vault_set_secret(text, text) from public, anon, authenticated;
revoke all on function public.vault_get_secret(text) from public, anon, authenticated;
grant execute on function public.vault_set_secret(text, text) to service_role;
grant execute on function public.vault_get_secret(text) to service_role;
