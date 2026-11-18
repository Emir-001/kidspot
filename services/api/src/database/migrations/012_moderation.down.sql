-- LOSSY: the moderation_actions audit trail and reviews.moderation_reason are dropped.
DROP INDEX IF EXISTS reports_target_idx;
DROP INDEX IF EXISTS reviews_pending_idx;
ALTER TABLE reviews DROP COLUMN IF EXISTS moderation_reason;
DROP TABLE IF EXISTS moderation_actions;
