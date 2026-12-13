-- Drops the edit counter. Only the optimistic-locking counter is lost (no
-- venue content); re-applying 015 restarts every venue at version 1.
ALTER TABLE venues DROP COLUMN IF EXISTS version;
