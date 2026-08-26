-- Liability balances must be zero or negative.
--
-- Net worth is a plain sum of every account's latest balance, which is only
-- correct if liabilities carry their own sign. Without this, a positive debt
-- balance is silently added to net worth, and any caller that instead does
-- `assets - abs(liabilities)` disagrees with the trigger. Caught by the two
-- computing different totals for the same day.

-- Any existing positive liability balance is a data error; clamp before
-- constraining so the migration cannot fail on real rows.
update public.account_balances b
   set amount_minor = -abs(b.amount_minor)
  from public.accounts a
 where a.id = b.account_id and a.is_liability and b.amount_minor > 0;

create or replace function public.assert_liability_sign()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_is_liability boolean;
begin
  select is_liability into v_is_liability from public.accounts where id = new.account_id;

  if v_is_liability and new.amount_minor > 0 then
    raise exception 'A liability balance cannot be positive (got %)', new.amount_minor
      using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger account_balances_sign
  before insert or update on public.account_balances
  for each row execute function public.assert_liability_sign();
