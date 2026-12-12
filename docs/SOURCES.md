# Alert sources

Only sources whose use is **authorised** and whose **provenance can be shown** may be integrated. No source is configured in this version.

## Adding a source

1. Obtain written permission from the issuing organisation and record it (who, scope, date, contact).
2. Agree a mapping from their areas to this app's zones (zones must be broad).
3. Configure it on the server: `OFFICIAL_SOURCE_FEEDS=sourceId=https://...` (HTTPS only), and replace the placeholder `provenance` text in `buildAdapters` with the authorisation reference, or implement a dedicated `AlertSourceAdapter` (e.g. for CAP feeds).
4. Removing a source from configuration disables it on next start; its alerts disappear from the app.

## JSON feed format (`JsonFeedAlertSource`)

```json
{ "alerts": [ {
  "id": "stable-id", "regionId": "region-id", "zoneIds": ["zone-id"],
  "type": "official_information | incident | report_summary",
  "severity": "advisory | warning | urgent",
  "status": "official | confirmed | unconfirmed",
  "title": "...", "body": "...", "officialGuidance": "...",
  "publishedAt": "ISO-8601", "updatedAt": "ISO-8601", "expiresAt": "ISO-8601 | null"
} ] }
```

Items that fail validation or reference unknown zones are skipped. The feed must not contain points, paths or any data that could locate a device, operator or person.

## Guidance sources

Guidance rows (`safety_guidance`) must carry the issuing organisation, its URL when available, the issue date and `validated_by_competent_org = true` only when a competent organisation has validated it. The bundled general guidance is **not** validated and is labelled as such.
