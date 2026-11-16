-- Public-read bucket for review photos.
-- Uploads go through signed upload URLs minted by the KidSpot API with the
-- service role key (POST /api/v1/uploads/review-photo), so no INSERT policy
-- for anon/authenticated is needed. Public buckets serve
-- /storage/v1/object/public/review-photos/... without a SELECT policy.
--
-- Rollback: supabase/rollbacks/20261112000000_review_photos_bucket.down.sql
-- (Supabase CLI has no down migrations).

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'review-photos',
    'review-photos',
    TRUE,
    5 * 1024 * 1024,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public             = EXCLUDED.public,
    file_size_limit    = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;
