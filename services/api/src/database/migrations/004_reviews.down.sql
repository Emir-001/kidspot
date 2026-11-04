DROP TRIGGER IF EXISTS reviews_touch_trigger ON reviews;
DROP TRIGGER IF EXISTS venues_touch_trigger ON venues;
DROP TRIGGER IF EXISTS users_touch_trigger ON users;
DROP TRIGGER IF EXISTS reviews_rating_trigger ON reviews;

DROP FUNCTION IF EXISTS reviews_after_change();
DROP FUNCTION IF EXISTS refresh_venue_rating(UUID);
DROP FUNCTION IF EXISTS touch_updated_at();

DROP TABLE IF EXISTS reports;
DROP TABLE IF EXISTS review_helpful;
DROP TABLE IF EXISTS reviews;
