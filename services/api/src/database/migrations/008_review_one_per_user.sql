-- One review per user per venue (was: one per user per venue per month).
-- Authors edit their review with PATCH /reviews/:id instead of posting again.
-- Fails (and rolls back) if a user already has several reviews of one venue;
-- resolve those rows by hand before applying.
-- `review_month` is kept: dropping it would lose data and the down migration
-- needs it to restore the old constraint.

ALTER TABLE reviews DROP CONSTRAINT IF EXISTS reviews_venue_id_user_id_review_month_key;
ALTER TABLE reviews ADD CONSTRAINT reviews_venue_user_key UNIQUE (venue_id, user_id);
