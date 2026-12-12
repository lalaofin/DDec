# Data model

All tables have stable identifiers and `created_at` / `updated_at` (UTC). Schema: `apps/api/migrations/`.

| Entity | Table | Notes |
| --- | --- | --- |
| User | `users` | Email, scrypt password hash, role (`user`/`moderator`/`admin`), region, language. No name, phone, device id or IP. |
| (Session) | `sessions`, `recovery_tokens` | Only HMAC hashes of tokens are stored. |
| Region | `regions`, `zones` | Zones are broad named areas with a tile-grid position. An optional centroid rounded to 0.1° is used only on the device to suggest a zone. |
| AlertSource | `alert_sources` | Name, kind, provenance text, enabled flag, last success/attempt (for freshness). |
| Alert | `alerts`, `alert_zones` | Linked to zones, never to points. Status, type, severity, published/updated/expiry times, `is_demo`. |
| VerificationStatus | `verification_statuses` | `official`, `confirmed`, `unconfirmed` (public); `rejected`, `duplicate` (never public). |
| ObservationReport | `observation_reports`, `report_photos` | See below. |
| SafetyGuidance | `safety_guidance` (+ bundled in code) | Source, issue date, region (or null for general), validation flag, `is_demo`. |
| NotificationPreference | `notification_preferences` | One row per user and category. Deliveries in `notification_deliveries` (status only). |
| ModerationEvent | `moderation_events` | Decision, moderator, competent-source reference. |
| AuditEvent | `audit_events` | Actor id, action, target type/id. No content, emails, zones or IPs. |

## Separation of accounts and reports

`observation_reports.reporter_ref = HMAC-SHA256(REPORTER_REF_SECRET, "reporter:" + user_id)`. Reports have no `user_id` column, so the report table cannot be joined to accounts without the server secret. The API can still list and delete a user's own reports, and refuse self-moderation. Moderators never see reporter identity.

## Report minimisation

- Area: a zone id only. No coordinates are accepted or stored (unknown fields are stripped by validation).
- Time: a window of at most 6 hours within the last 7 days, rounded outwards to 15 minutes.
- Description: optional, ≤ 280 characters; coordinates, plus codes and links are refused.
- Photo: optional JPEG, re-encoded on the device and stripped of APP1–APP15/COM segments on the server; moderator-only; deleted after 30 days.

## Distinguishing kinds of information

| Kind | How it is marked |
| --- | --- |
| Fictional | `is_demo = true`, `[DEMO]` prefix, demo badge and banner |
| Unconfirmed | status `unconfirmed` / report state `under_review`, "Unconfirmed – under review" badge (dotted, `?`) |
| Validated | status `official` (■) or `confirmed` (✔, requires a competent-source reference) |
