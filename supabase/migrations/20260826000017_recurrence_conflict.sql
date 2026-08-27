-- Make the recurrence key a real unique constraint.
--
-- Two reasons the partial index was wrong:
--   1. ON CONFLICT cannot infer a partial index, so the materialiser's upsert
--      failed with 42P10 rather than deduplicating.
--   2. Excluding soft-deleted rows meant a generated transaction the user had
--      deleted would be silently regenerated on the next run. A delete should
--      stick.
--
-- NULLs are distinct by default, so ordinary non-recurring transactions (which
-- have NULL on both columns) never collide with each other.

drop index if exists public.transactions_recurrence_uniq;

alter table public.transactions
  add constraint transactions_recurrence_uniq
  unique (recurring_rule_id, recurrence_date);
