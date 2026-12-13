-- Restore 004's refresh_venue_rating (no venue row lock; racy under concurrency).
CREATE OR REPLACE FUNCTION refresh_venue_rating(p_venue_id UUID)
RETURNS VOID AS $$
BEGIN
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
