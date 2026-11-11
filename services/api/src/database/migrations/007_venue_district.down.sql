-- Drops the district values. Seeded districts come back with `npm run db:seed`;
-- districts edited by hand directly in the database would be lost.
ALTER TABLE venues DROP COLUMN IF EXISTS district;
