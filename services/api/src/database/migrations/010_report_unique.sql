-- One report per reporter per target: the same user cannot flag the same
-- review/venue/photo/user repeatedly (API answers 409 already_reported).
--
-- Fails loudly instead of deleting data when duplicates already exist:
-- resolve them by hand first, e.g. keep the oldest report per triple.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM reports
        WHERE reporter_id IS NOT NULL
        GROUP BY reporter_id, target_type, target_id
        HAVING count(*) > 1
    ) THEN
        RAISE EXCEPTION 'reports has duplicate (reporter_id, target_type, target_id) rows; deduplicate before applying 010';
    END IF;
END $$;

-- reporter_id is NULL after the reporter's account is purged (ON DELETE SET NULL);
-- NULLs are distinct in a unique constraint, so anonymised reports never collide.
ALTER TABLE reports
    ADD CONSTRAINT reports_reporter_target_key UNIQUE (reporter_id, target_type, target_id);
