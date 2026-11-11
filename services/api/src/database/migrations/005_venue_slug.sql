-- URL slugs for venues (web detail pages) and a shared slugify function that
-- also derives city slugs (`GET /cities`, `GET /venues?city=<slug>`).

-- Transliterates Turkish/German/common Latin diacritics, lowercases and
-- collapses everything else to single dashes: 'Minik Kaşifler İzmir' -> 'minik-kasifler-izmir'.
-- IMMUTABLE so it can back an expression index.
CREATE OR REPLACE FUNCTION kidspot_slugify(input TEXT)
RETURNS TEXT
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
    SELECT trim(BOTH '-' FROM left(
        regexp_replace(
            lower(translate(
                replace(replace(input, 'ß', 'ss'), 'ẞ', 'SS'),
                'çÇğĞıİöÖşŞüÜäÄâÂàÀáÁãÃåÅéÉèÈêÊëËîÎïÏíÍìÌôÔóÓòÒõÕúÚùÙûÛñÑ',
                'cCgGiIoOsSuUaAaAaAaAaAaAeEeEeEeEiIiIiIiIoOoOoOoOuUuUuUnN'
            )),
            '[^a-z0-9]+', '-', 'g'
        ),
        120
    ))
$$;

ALTER TABLE venues ADD COLUMN IF NOT EXISTS slug VARCHAR(160);

-- Backfill: first venue per base slug keeps the clean slug, later ones get an id suffix.
WITH ranked AS (
    SELECT id,
           coalesce(nullif(kidspot_slugify(name || ' ' || city), ''), 'venue') AS base,
           row_number() OVER (
               PARTITION BY kidspot_slugify(name || ' ' || city)
               ORDER BY created_at, id
           ) AS rn
    FROM venues
    WHERE slug IS NULL
)
UPDATE venues v
SET slug = CASE
               WHEN r.rn = 1 THEN r.base
               ELSE r.base || '-' || left(replace(v.id::text, '-', ''), 8)
           END
FROM ranked r
WHERE r.id = v.id;

ALTER TABLE venues ALTER COLUMN slug SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS venues_slug_key ON venues (slug);
CREATE INDEX IF NOT EXISTS venues_city_slug_idx ON venues (kidspot_slugify(city));

-- New venues get a slug automatically. Slugs are not regenerated on rename
-- so published URLs stay stable.
CREATE OR REPLACE FUNCTION venues_set_slug()
RETURNS TRIGGER AS $$
DECLARE
    base TEXT;
BEGIN
    IF NEW.slug IS NULL OR NEW.slug = '' THEN
        base := coalesce(nullif(kidspot_slugify(NEW.name || ' ' || NEW.city), ''), 'venue');
        NEW.slug := base;
        IF EXISTS (SELECT 1 FROM venues WHERE slug = base AND id <> NEW.id) THEN
            NEW.slug := base || '-' || left(replace(NEW.id::text, '-', ''), 8);
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS venues_slug_trigger ON venues;
CREATE TRIGGER venues_slug_trigger
BEFORE INSERT ON venues
FOR EACH ROW EXECUTE FUNCTION venues_set_slug();
