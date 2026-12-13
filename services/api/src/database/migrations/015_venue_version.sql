-- Optimistic locking for venue edits (PATCH /venues/:id).
--
-- The editor sends back the `version` it loaded; the API updates only
-- `WHERE id = :id AND version = :version` and increments it. If someone else
-- saved in between, 0 rows match and the API answers 409 version_conflict
-- instead of silently overwriting their change (last write wins).
-- Existing rows start at 1.
ALTER TABLE venues ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
