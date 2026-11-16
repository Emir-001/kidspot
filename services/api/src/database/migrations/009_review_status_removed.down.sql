-- Restores the 3-value status check. Rows already 'removed' become 'rejected'
-- so they stay hidden (lossy: the reason "account deleted" is not kept).
UPDATE reviews SET status = 'rejected' WHERE status = 'removed';
ALTER TABLE reviews DROP CONSTRAINT IF EXISTS reviews_status_check;
ALTER TABLE reviews ADD CONSTRAINT reviews_status_check
    CHECK (status IN ('pending', 'published', 'rejected'));
