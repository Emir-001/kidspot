-- Fully reversible: only drops the constraint, no data is touched.
ALTER TABLE reports DROP CONSTRAINT IF EXISTS reports_reporter_target_key;
