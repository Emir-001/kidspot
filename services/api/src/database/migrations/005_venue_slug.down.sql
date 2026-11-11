-- Slugs are derived from name + city, so dropping them loses no source data;
-- re-applying 005 regenerates them (renamed venues would get new slugs).
DROP TRIGGER IF EXISTS venues_slug_trigger ON venues;
DROP FUNCTION IF EXISTS venues_set_slug();
DROP INDEX IF EXISTS venues_city_slug_idx;
DROP INDEX IF EXISTS venues_slug_key;
ALTER TABLE venues DROP COLUMN IF EXISTS slug;
DROP FUNCTION IF EXISTS kidspot_slugify(TEXT);
