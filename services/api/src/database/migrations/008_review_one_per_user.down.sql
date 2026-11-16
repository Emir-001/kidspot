-- Loosens back to one review per user per venue per month. Always succeeds:
-- every row set unique on (venue, user) is also unique on (venue, user, month).
ALTER TABLE reviews DROP CONSTRAINT IF EXISTS reviews_venue_user_key;
ALTER TABLE reviews ADD CONSTRAINT reviews_venue_id_user_id_review_month_key
    UNIQUE (venue_id, user_id, review_month);
