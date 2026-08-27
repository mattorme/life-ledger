-- Make the import key a real unique constraint.
--
-- Same defect as the recurrence key: ON CONFLICT cannot infer a partial
-- index, so every upsert keyed on external_id failed with 42P10. That broke
-- both the GitHub sync and CSV import — the parsers were tested, the writes
-- were not.
--
-- NULLs are distinct, so measurements with no external_id (everything logged
-- by hand or derived by a trigger) never collide with each other.

drop index if exists public.measurements_external_uniq;

alter table public.measurements
  add constraint measurements_external_uniq
  unique (user_id, metric_id, external_id);
