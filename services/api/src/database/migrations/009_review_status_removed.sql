-- 'removed': hidden because the author deleted their account (DELETE /users/me).
-- Every public read filters on status = 'published', and reviews_rating_trigger
-- recomputes venues.average_rating / review_count on the status UPDATE, so
-- removed reviews drop out of lists, category ratings and search aggregates
-- immediately. The rows themselves go with the 30-day purge (ON DELETE CASCADE).

ALTER TABLE reviews DROP CONSTRAINT IF EXISTS reviews_status_check;
ALTER TABLE reviews ADD CONSTRAINT reviews_status_check
    CHECK (status IN ('pending', 'published', 'rejected', 'removed'));
