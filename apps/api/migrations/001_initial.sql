-- Initial schema. See docs/DATA_MODEL.md for the rationale of each table.
-- Principles: no coordinates anywhere, account data separated from reports,
-- fictional data flagged with is_demo, timestamps in UTC.

CREATE TABLE IF NOT EXISTS regions (
  id            text PRIMARY KEY,
  name          text NOT NULL,
  country_code  char(2) NOT NULL,
  is_demo       boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS zones (
  id          text PRIMARY KEY,
  region_id   text NOT NULL REFERENCES regions(id) ON DELETE CASCADE,
  name        text NOT NULL,
  grid_col    smallint NOT NULL,
  grid_row    smallint NOT NULL,
  -- Rounded to 0.1 degree; used only by clients to map a device position to a zone.
  approx_lat  numeric(4,1),
  approx_lon  numeric(4,1),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS zones_region_idx ON zones(region_id);

-- ---------- Accounts (kept separate from reports) ----------
CREATE TABLE IF NOT EXISTS users (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email          text NOT NULL UNIQUE,
  password_hash  text NOT NULL,
  role           text NOT NULL DEFAULT 'user' CHECK (role IN ('user','moderator','admin')),
  region_id      text REFERENCES regions(id) ON DELETE SET NULL,
  language       text NOT NULL DEFAULT 'en' CHECK (language IN ('en','fr')),
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash   text NOT NULL UNIQUE,
  kind         text NOT NULL CHECK (kind IN ('cookie','bearer')),
  expires_at   timestamptz NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);

CREATE TABLE IF NOT EXISTS recovery_tokens (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  text NOT NULL UNIQUE,
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS notification_preferences (
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category     text NOT NULL CHECK (category IN ('official_alerts','followed_alert_updates','important_guidance','data_availability')),
  enabled      boolean NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, category)
);

-- ---------- Sources and alerts ----------
CREATE TABLE IF NOT EXISTS alert_sources (
  id           text PRIMARY KEY,
  name         text NOT NULL,
  kind         text NOT NULL CHECK (kind IN ('official_authority','humanitarian_org','demo')),
  provenance   text NOT NULL,
  url          text,
  is_demo      boolean NOT NULL DEFAULT false,
  enabled      boolean NOT NULL DEFAULT false,
  last_success_at  timestamptz,
  last_attempt_at  timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS verification_statuses (
  code         text PRIMARY KEY,
  description  text NOT NULL,
  is_public    boolean NOT NULL
);
INSERT INTO verification_statuses (code, description, is_public) VALUES
  ('official',    'Issued directly by an authorised official source', true),
  ('confirmed',   'Incident confirmed by a competent source', true),
  ('unconfirmed', 'Not verified; includes reports under review', true),
  ('rejected',    'Reviewed and not accepted; never public', false),
  ('duplicate',   'Merged into another report; never public', false)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS alerts (
  id                 text PRIMARY KEY,
  region_id          text NOT NULL REFERENCES regions(id) ON DELETE CASCADE,
  source_id          text NOT NULL REFERENCES alert_sources(id),
  external_id        text,
  type               text NOT NULL CHECK (type IN ('official_information','incident','report_summary')),
  severity           text NOT NULL CHECK (severity IN ('advisory','warning','urgent')),
  status             text NOT NULL REFERENCES verification_statuses(code),
  title              text NOT NULL,
  body               text NOT NULL,
  official_guidance  text,
  published_at       timestamptz NOT NULL,
  expires_at         timestamptz,
  is_demo            boolean NOT NULL DEFAULT false,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source_id, external_id)
);
CREATE TABLE IF NOT EXISTS alert_zones (
  alert_id  text NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
  zone_id   text NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
  PRIMARY KEY (alert_id, zone_id)
);
CREATE INDEX IF NOT EXISTS alerts_region_idx ON alerts(region_id, published_at DESC);

CREATE TABLE IF NOT EXISTS alert_follows (
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  alert_id    text NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, alert_id)
);

-- ---------- Reports ----------
-- reporter_ref is HMAC(user_id, REPORTER_REF_SECRET): reports cannot be joined
-- to accounts without the server secret, but owners can still list/delete them.
-- No IP address, device identifier or coordinates are stored.
CREATE TABLE IF NOT EXISTS observation_reports (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_ref    text NOT NULL,
  region_id       text NOT NULL REFERENCES regions(id) ON DELETE CASCADE,
  zone_id         text NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
  category        text NOT NULL CHECK (category IN ('aerial_object_seen','aerial_object_heard','explosion_or_impact_heard','debris_seen','other')),
  window_start    timestamptz NOT NULL,
  window_end      timestamptz NOT NULL,
  description     text CHECK (char_length(description) <= 280),
  state           text NOT NULL DEFAULT 'under_review' CHECK (state IN ('under_review','confirmed','rejected','duplicate')),
  duplicate_of    uuid REFERENCES observation_reports(id) ON DELETE SET NULL,
  is_demo         boolean NOT NULL DEFAULT false,
  decided_at      timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (window_end >= window_start)
);
CREATE INDEX IF NOT EXISTS reports_reporter_idx ON observation_reports(reporter_ref, created_at DESC);
CREATE INDEX IF NOT EXISTS reports_queue_idx ON observation_reports(state, created_at);
CREATE INDEX IF NOT EXISTS reports_region_idx ON observation_reports(region_id, window_end);

-- Photos are stored apart from reports, visible to moderators only, and purged after 30 days.
CREATE TABLE IF NOT EXISTS report_photos (
  report_id   uuid PRIMARY KEY REFERENCES observation_reports(id) ON DELETE CASCADE,
  content     bytea NOT NULL,
  mime_type   text NOT NULL CHECK (mime_type = 'image/jpeg'),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS moderation_events (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id         uuid NOT NULL REFERENCES observation_reports(id) ON DELETE CASCADE,
  moderator_id      uuid REFERENCES users(id) ON DELETE SET NULL,
  decision          text NOT NULL CHECK (decision IN ('confirm','reject','mark_duplicate')),
  source_reference  text,
  created_at        timestamptz NOT NULL DEFAULT now()
);

-- Sensitive-action log. No report content, no locations, no emails.
CREATE TABLE IF NOT EXISTS audit_events (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id     uuid,
  action       text NOT NULL,
  target_type  text NOT NULL,
  target_id    text,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_created_idx ON audit_events(created_at);

-- ---------- Guidance ----------
CREATE TABLE IF NOT EXISTS safety_guidance (
  id                         text PRIMARY KEY,
  region_id                  text REFERENCES regions(id) ON DELETE CASCADE,
  language                   text NOT NULL CHECK (language IN ('en','fr')),
  title                      text NOT NULL,
  steps                      jsonb NOT NULL,
  source_name                text NOT NULL,
  source_url                 text,
  issued_at                  timestamptz,
  validated_by_competent_org boolean NOT NULL DEFAULT false,
  is_demo                    boolean NOT NULL DEFAULT false,
  created_at                 timestamptz NOT NULL DEFAULT now(),
  updated_at                 timestamptz NOT NULL DEFAULT now()
);

-- ---------- Notifications ----------
CREATE TABLE IF NOT EXISTS push_tokens (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token       text NOT NULL UNIQUE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS notification_deliveries (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category     text NOT NULL,
  reference_id text,
  status       text NOT NULL CHECK (status IN ('sent','failed','skipped_preference','skipped_rate_limit','skipped_no_channel')),
  attempts     smallint NOT NULL DEFAULT 1,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS deliveries_user_idx ON notification_deliveries(user_id, category, created_at);

CREATE TABLE IF NOT EXISTS schema_migrations (
  name        text PRIMARY KEY,
  applied_at  timestamptz NOT NULL DEFAULT now()
);
