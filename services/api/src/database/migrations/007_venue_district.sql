-- Neighbourhood / district ("semt") shown on venue cards and detail pages,
-- e.g. 'Kadıköy', 'Çankaya', 'Camden', 'Kreuzberg'. Nullable: venues submitted
-- through the API do not provide it yet.
ALTER TABLE venues ADD COLUMN IF NOT EXISTS district VARCHAR(100);
