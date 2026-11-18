-- Per-photo moderation state. Until now photos lived in reviews.photos TEXT[]
-- with no way to hold one back for review.
--
-- Existing photos are copied as 'approved' (they were already public; this is
-- deliberately retroactive). Photos uploaded from now on start as 'pending' and
-- only appear on public endpoints once an admin approves them.
--
-- reviews.photos is left in place, no longer read or written by the API
-- (legacy, to be dropped in a later migration), so this migration destroys no
-- data and 011.down can restore it.

CREATE TABLE IF NOT EXISTS review_photos (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    review_id    UUID NOT NULL REFERENCES reviews (id) ON DELETE CASCADE,
    user_id      UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    -- Object path inside the review-photos bucket: <userId>/<venueId>/<uuid>.<ext>
    storage_path TEXT NOT NULL,
    url          TEXT NOT NULL,
    position     SMALLINT NOT NULL DEFAULT 0,
    status       TEXT NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'approved', 'rejected')),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (review_id, url)
);

CREATE INDEX IF NOT EXISTS review_photos_review_idx ON review_photos (review_id, position);
CREATE INDEX IF NOT EXISTS review_photos_pending_idx ON review_photos (created_at)
    WHERE status = 'pending';

INSERT INTO review_photos (review_id, user_id, storage_path, url, position, status, created_at)
SELECT r.id,
       r.user_id,
       coalesce(substring(t.url FROM '/review-photos/(.+)$'), t.url),
       t.url,
       (t.ord - 1)::smallint,
       'approved',
       r.created_at
FROM reviews r
CROSS JOIN LATERAL unnest(r.photos) WITH ORDINALITY AS t(url, ord)
ON CONFLICT (review_id, url) DO NOTHING;

COMMENT ON COLUMN reviews.photos IS
    'DEPRECATED legacy copy; the source of truth is review_photos (migration 011).';
