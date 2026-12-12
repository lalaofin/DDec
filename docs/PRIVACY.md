# Privacy and data retention

## What is collected

| Data | Why | Where |
| --- | --- | --- |
| Region, language, notification choices | Filter alerts, show the right language | On the device; also on the account if signed in |
| Email + password hash | Optional account, only needed to report | `users` |
| Reports (zone, category, rounded time window, optional text/photo) | Moderation and aggregated statistics | `observation_reports`, `report_photos` |

Not collected: precise or continuous location, background location, device identifiers, advertising ids, contacts, IP addresses in the database, raw audio.

## Location

Never requested at onboarding. When reporting, the user may tap "Use my approximate location once": the OS is asked for a low-accuracy position (Android: coarse permission only, fine/background permissions are blocked in the manifest; iOS: reduced accuracy by default), the device rounds it to 0.1° and maps it to the nearest zone, and the coordinates are discarded. Only the zone id is sent. Manual selection is always available.

## Retention (enforced by `pnpm --filter @ddec/api retention`)

| Data | Kept for |
| --- | --- |
| Reports | 180 days (owners can delete any time) |
| Photos | 30 days |
| Descriptions of rejected/duplicate reports | erased 30 days after the decision |
| Sessions | 30 days |
| Notification delivery records | 30 days |
| Audit events (no personal content) | 365 days |

Account deletion removes the user, sessions, preferences, follows and all their reports immediately.

## Logging

API logs contain method, route pattern, status code and timing only: no bodies, query strings, headers, cookies, IP addresses, emails or report content. The rate limiter keeps client IPs in memory only. Audit events record who did what to which record id, without content.

## Limitations

- The operator of the server can still read report descriptions and photos (moderation requires it).
- Rounding and aggregation reduce, but cannot eliminate, re-identification risk in sparsely populated zones. Zones must be broad, and the k-threshold may need raising locally.
- Photos can contain identifying content (faces, landmarks) that metadata stripping cannot remove.
