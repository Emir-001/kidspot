-- Serialise the rating aggregate per venue.
--
-- 004's refresh_venue_rating recomputed count/avg with sub-queries and wrote
-- them with one UPDATE. Under READ COMMITTED two transactions writing reviews
-- of the same venue at once each computed the aggregate from a snapshot that
-- did not contain the other's uncommitted review; the second UPDATE waited for
-- the first one's row lock and then wrote its own stale values (lost update:
-- 20 concurrent reviews could leave review_count = 1).
--
-- Now the venue row is locked FIRST. A concurrent writer waits on that lock;
-- once it is granted, the next statement (the UPDATE) takes a fresh snapshot
-- in which the other transaction's committed review is visible.
--
-- FOR NO KEY UPDATE (not FOR UPDATE): inserting a review already holds
-- FOR KEY SHARE on the venue via the reviews.venue_id foreign key, which
-- FOR UPDATE would conflict with (two inserters would deadlock). FOR NO KEY
-- UPDATE is the lock the UPDATE below takes anyway and conflicts only with
-- itself here, so it serialises the writers without new deadlocks.
CREATE OR REPLACE FUNCTION refresh_venue_rating(p_venue_id UUID)
RETURNS VOID AS $$
BEGIN
    PERFORM 1 FROM venues WHERE id = p_venue_id FOR NO KEY UPDATE;

    UPDATE venues v
    SET average_rating = coalesce((
            SELECT round(avg(r.overall_rating)::numeric, 2)
            FROM reviews r
            WHERE r.venue_id = p_venue_id AND r.status = 'published'
        ), 0),
        review_count = (
            SELECT count(*) FROM reviews r
            WHERE r.venue_id = p_venue_id AND r.status = 'published'
        )
    WHERE v.id = p_venue_id;
END;
$$ LANGUAGE plpgsql;
