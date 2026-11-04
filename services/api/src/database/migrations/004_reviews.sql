-- Reviews, helpful votes, reports and venue rating aggregates.

CREATE TABLE IF NOT EXISTS reviews (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    venue_id           UUID NOT NULL REFERENCES venues (id) ON DELETE CASCADE,
    user_id            UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    overall_rating     SMALLINT NOT NULL CHECK (overall_rating BETWEEN 1 AND 5),
    cleanliness_rating SMALLINT CHECK (cleanliness_rating BETWEEN 1 AND 5),
    fun_rating         SMALLINT CHECK (fun_rating BETWEEN 1 AND 5),
    safety_rating      SMALLINT CHECK (safety_rating BETWEEN 1 AND 5),
    comment            TEXT CHECK (comment IS NULL OR char_length(comment) BETWEEN 20 AND 4000),
    photos             TEXT[] NOT NULL DEFAULT '{}',
    visit_date         DATE,
    helpful_count      INTEGER NOT NULL DEFAULT 0,
    status             TEXT NOT NULL DEFAULT 'published'
                       CHECK (status IN ('pending', 'published', 'rejected')),
    -- One review per user per venue per calendar month keeps the rating honest
    -- without blocking return visits. Set by the API on insert.
    review_month       DATE NOT NULL DEFAULT (date_trunc('month', now())::date),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (venue_id, user_id, review_month)
);

CREATE INDEX IF NOT EXISTS reviews_venue_idx ON reviews (venue_id, created_at DESC)
    WHERE status = 'published';
CREATE INDEX IF NOT EXISTS reviews_user_idx ON reviews (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS review_helpful (
    review_id  UUID NOT NULL REFERENCES reviews (id) ON DELETE CASCADE,
    user_id    UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (review_id, user_id)
);

CREATE TABLE IF NOT EXISTS reports (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reporter_id UUID REFERENCES users (id) ON DELETE SET NULL,
    target_type TEXT NOT NULL CHECK (target_type IN ('review', 'venue', 'photo', 'user')),
    target_id   UUID NOT NULL,
    reason      TEXT NOT NULL CHECK (reason IN ('spam', 'offensive', 'child_safety', 'inaccurate', 'other')),
    details     TEXT,
    status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS reports_status_idx ON reports (status, created_at);

-- Recompute a venue's aggregate rating whenever published reviews change.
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

CREATE OR REPLACE FUNCTION reviews_after_change()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        PERFORM refresh_venue_rating(OLD.venue_id);
        RETURN OLD;
    END IF;
    PERFORM refresh_venue_rating(NEW.venue_id);
    IF TG_OP = 'UPDATE' AND NEW.venue_id <> OLD.venue_id THEN
        PERFORM refresh_venue_rating(OLD.venue_id);
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS reviews_rating_trigger ON reviews;
CREATE TRIGGER reviews_rating_trigger
AFTER INSERT OR UPDATE OR DELETE ON reviews
FOR EACH ROW EXECUTE FUNCTION reviews_after_change();

-- Keep updated_at fresh on mutable tables.
CREATE OR REPLACE FUNCTION touch_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS users_touch_trigger ON users;
CREATE TRIGGER users_touch_trigger
BEFORE UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

DROP TRIGGER IF EXISTS venues_touch_trigger ON venues;
CREATE TRIGGER venues_touch_trigger
BEFORE UPDATE ON venues
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

DROP TRIGGER IF EXISTS reviews_touch_trigger ON reviews;
CREATE TRIGGER reviews_touch_trigger
BEFORE UPDATE ON reviews
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
