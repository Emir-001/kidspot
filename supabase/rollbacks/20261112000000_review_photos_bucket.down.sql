-- Reverts migrations/20261112000000_review_photos_bucket.sql.
--
-- DATA LOSS: every uploaded review photo is lost. Storage blocks direct
-- DELETEs on storage.objects, so empty the bucket first through the Storage
-- API (Studio "Empty bucket", or supabase-js `storage.emptyBucket('review-photos')`
-- with the service role key), then run:

DELETE FROM storage.buckets WHERE id = 'review-photos';
