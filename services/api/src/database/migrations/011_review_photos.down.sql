-- Restores reviews.photos from review_photos. LOSSY for moderation state:
-- only 'approved' photos are written back (pending/rejected ones are NOT
-- re-published; their rows are dropped, pending storage objects stay orphaned
-- in the bucket). Reviews whose photos are all non-approved get an empty array.
UPDATE reviews r
SET photos = coalesce(s.urls, '{}')
FROM reviews r2
LEFT JOIN (
    SELECT review_id, array_agg(url ORDER BY position, created_at) AS urls
    FROM review_photos
    WHERE status = 'approved'
    GROUP BY review_id
) s ON s.review_id = r2.id
WHERE r.id = r2.id
  AND EXISTS (SELECT 1 FROM review_photos p WHERE p.review_id = r.id)
  AND r.photos IS DISTINCT FROM coalesce(s.urls, '{}');

COMMENT ON COLUMN reviews.photos IS NULL;
DROP TABLE IF EXISTS review_photos;
