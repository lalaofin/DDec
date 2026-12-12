-- Adds the "acoustic_cue" observation category. A user may pick it manually
-- when sending a normal, moderated report; detections are never uploaded automatically.
ALTER TABLE observation_reports DROP CONSTRAINT IF EXISTS observation_reports_category_check;
ALTER TABLE observation_reports ADD CONSTRAINT observation_reports_category_check
  CHECK (category IN ('aerial_object_seen','aerial_object_heard','explosion_or_impact_heard','debris_seen','acoustic_cue','other'));
