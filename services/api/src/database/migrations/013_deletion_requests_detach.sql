-- The purge job hard-deletes the users row. deletion_requests.user_id was
-- ON DELETE CASCADE, which would erase the request (the only proof that the
-- erasure was carried out) together with the user. The FK is dropped and
-- user_id stays a plain UUID: the request row survives as the audit record
-- (id, user_id, requested_at, scheduled_for, processed_at) and holds no
-- personal data beyond the opaque id.
--
-- attempts / last_error / last_attempt_at record failed purge runs; a request
-- stays processed_at IS NULL (and is retried) until storage, the auth user and
-- the users row are all gone.

ALTER TABLE deletion_requests DROP CONSTRAINT IF EXISTS deletion_requests_user_id_fkey;
ALTER TABLE deletion_requests
    ADD COLUMN IF NOT EXISTS attempts        INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS last_error      TEXT,
    ADD COLUMN IF NOT EXISTS last_attempt_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS deletion_requests_due_idx
    ON deletion_requests (scheduled_for) WHERE processed_at IS NULL;
