-- Venues, opening hours and photos.

CREATE TABLE IF NOT EXISTS venues (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id     UUID REFERENCES users (id) ON DELETE SET NULL,
    name              VARCHAR(255) NOT NULL,
    description       TEXT,
    venue_type        TEXT NOT NULL
                      CHECK (venue_type IN ('restaurant', 'cafe', 'park', 'playground',
                                            'museum', 'aquapark', 'indoor_play', 'zoo',
                                            'library', 'other')),
    age_min           SMALLINT NOT NULL DEFAULT 0 CHECK (age_min BETWEEN 0 AND 18),
    age_max           SMALLINT NOT NULL DEFAULT 12 CHECK (age_max BETWEEN 0 AND 18),
    location          GEOGRAPHY(POINT, 4326) NOT NULL,
    address           TEXT NOT NULL,
    city              VARCHAR(100) NOT NULL,
    country           CHAR(2) NOT NULL,
    timezone          TEXT NOT NULL DEFAULT 'Europe/Istanbul',
    phone             VARCHAR(32),
    website           TEXT,
    price_range       TEXT NOT NULL DEFAULT 'medium'
                      CHECK (price_range IN ('free', 'low', 'medium', 'high')),
    price_amount      NUMERIC(10, 2),
    has_parking       BOOLEAN NOT NULL DEFAULT FALSE,
    has_wc            BOOLEAN NOT NULL DEFAULT TRUE,
    has_baby_changing BOOLEAN NOT NULL DEFAULT FALSE,
    is_accessible     BOOLEAN NOT NULL DEFAULT FALSE,
    is_indoor         BOOLEAN NOT NULL DEFAULT TRUE,
    is_outdoor        BOOLEAN NOT NULL DEFAULT FALSE,
    status            TEXT NOT NULL DEFAULT 'draft'
                      CHECK (status IN ('draft', 'pending', 'published', 'suspended')),
    verified          BOOLEAN NOT NULL DEFAULT FALSE,
    verified_by       UUID REFERENCES users (id) ON DELETE SET NULL,
    -- Denormalised rating aggregates, maintained by trigger (004).
    average_rating    NUMERIC(3, 2) NOT NULL DEFAULT 0,
    review_count      INTEGER NOT NULL DEFAULT 0,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    search_vector     TSVECTOR GENERATED ALWAYS AS (
        to_tsvector('simple',
            coalesce(name, '') || ' ' ||
            coalesce(description, '') || ' ' ||
            coalesce(city, '') || ' ' ||
            coalesce(address, ''))
    ) STORED
);

CREATE INDEX IF NOT EXISTS venues_location_gist ON venues USING GIST (location);
CREATE INDEX IF NOT EXISTS venues_search_gin ON venues USING GIN (search_vector);
CREATE INDEX IF NOT EXISTS venues_name_trgm ON venues USING GIN (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS venues_city_type_idx ON venues (city, venue_type);
CREATE INDEX IF NOT EXISTS venues_age_idx ON venues (age_min, age_max);
CREATE INDEX IF NOT EXISTS venues_published_idx ON venues (status) WHERE status = 'published';

CREATE TABLE IF NOT EXISTS venue_hours (
    venue_id    UUID NOT NULL REFERENCES venues (id) ON DELETE CASCADE,
    day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6), -- 0 = Sunday
    opens_at    TIME,
    closes_at   TIME,
    is_closed   BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (venue_id, day_of_week)
);

CREATE TABLE IF NOT EXISTS venue_photos (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    venue_id          UUID NOT NULL REFERENCES venues (id) ON DELETE CASCADE,
    url               TEXT NOT NULL,
    sort_order        SMALLINT NOT NULL DEFAULT 0,
    moderation_status TEXT NOT NULL DEFAULT 'pending'
                      CHECK (moderation_status IN ('pending', 'approved', 'rejected')),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS venue_photos_venue_idx ON venue_photos (venue_id, sort_order);
