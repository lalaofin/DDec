# Architecture

```
apps/mobile (Expo, iOS/Android) ──┐ bearer token in SecureStore
                                  ├──► apps/api (Fastify) ──► PostgreSQL
apps/web (Next.js) ──/api proxy───┘ httpOnly SameSite=Strict cookie
          ▲                ▲
          └── packages/shared (types, validation, rules, copy, demo data)
```

## Why this shape

- **One TypeScript monorepo (pnpm workspaces).** Validation, the verification state machine, aggregation and UI copy are written once in `packages/shared` and imported by the API, web and mobile apps, so the server and clients cannot disagree about what is valid or publishable. The server always re-validates.
- **React Native (Expo) + Next.js rather than a single React Native Web app.** Next.js gives a fast, accessible, server-rendered web app with a same-origin API proxy (which keeps the session cookie httpOnly and SameSite=Strict). The trade-off is two UI layers; shared code is limited to logic and copy, not components.
- **Fastify + plain SQL (pg) rather than an ORM.** Fewer dependencies and SQL that is easy to audit for privacy (what is stored, what is joined). Migrations are numbered SQL files.
- **Built-in session auth rather than a third-party identity provider.** Keeps account data in one place and avoids sending emails or identifiers to another provider. Trade-off: the project owns password hashing (scrypt), session revocation and recovery. A hosted provider can replace `AuthService` later.

## Service interfaces (provider-independent)

| Concern | Interface | Default implementation |
| --- | --- | --- |
| Authorised alert sources | `AlertSourceAdapter` (`apps/api/src/services/alertSources.ts`) | `DemoAlertSource`, `JsonFeedAlertSource` |
| Report validation and moderation | `ModerationService` + shared `applyModerationDecision` | Human moderation, source reference required |
| Notifications | `NotificationTransport` | `NoopTransport` (nothing sent until a provider is configured) |
| Regions and guidance | `RegionGuidanceService` | DB-backed + bundled general guidance |
| Statistical aggregation | `StatisticsService` + shared `aggregateForMap` / `aggregateStatistics` | k-threshold, delay, coarse buckets |
| Account recovery mail | `Mailer` | `DevMailer` (sends nothing) |

## Failure handling

| Situation | Behaviour |
| --- | --- |
| Source unavailable or slow | 10 s timeout; previous alerts kept; health becomes *stale* (>30 min) then *unavailable* (>3 h) and is shown to users. |
| Source authorisation revoked | Source removed from config is disabled at start-up; its alerts are hidden everywhere. |
| Incomplete feed items / unknown areas | Item skipped and counted; the app never guesses a location. |
| Conflicting versions of an alert | The most recently updated version wins. |
| Duplicate reports | Same account: refused (409). Different accounts: kept, shown to moderators as "similar reports", mergeable as duplicates. |
| Unverified / rejected reports | Never shown individually. Unverified appear only as delayed counts ≥ 3; rejected/duplicate never appear. |
| Undelivered notifications | One retry, outcome recorded in `notification_deliveries` (no content). |
| Expired or revoked consent | Location/notification/microphone permission is re-checked each time; denial falls back to manual selection or "off". Expired sessions return 401 and the client signs out. |
| Client offline | Last good response is cached on the device and shown with "Showing saved information… may be out of date". |
