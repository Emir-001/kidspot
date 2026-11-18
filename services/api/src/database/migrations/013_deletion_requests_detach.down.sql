-- LOSSY: requests whose user was already purged have no users row to point at,
-- so they are deleted before the FK (ON DELETE CASCADE, as in 002) is restored.
-- That erases the audit record of those completed erasures.
DROP INDEX IF EXISTS deletion_requests_due_idx;
DELETE FROM deletion_requests d WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = d.user_id);
ALTER TABLE deletion_requests
    DROP COLUMN IF EXISTS last_attempt_at,
    DROP COLUMN IF EXISTS last_error,
    DROP COLUMN IF EXISTS attempts;
ALTER TABLE deletion_requests
    ADD CONSTRAINT deletion_requests_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;
