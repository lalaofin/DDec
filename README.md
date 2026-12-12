# Civilian Safety Information

A cross-platform app for civilians in at-risk areas. It shares **safety alerts and guidance from authorised sources**, lets people **send private observation reports** that are moderated, and shows **aggregated, delayed, approximate** information on a map and in retrospective statistics.

> **Safety limits (by design).** This app does not track, locate or predict the movement of drones; it never maps users; it does no signal analysis or triangulation; it has no interception or counter-drone features; and it never publishes unverified reports precisely. It does not guarantee that any place is safe or dangerous and does not replace official alert systems or local emergency instructions.

## What's in the repository

| Path | What it is |
| --- | --- |
| `packages/shared` | TypeScript domain types, zod validation, verification state machine, aggregation rules, demo data, bundled guidance, UI copy (en/fr), experimental acoustic heuristic. Used by every app. |
| `apps/api` | Fastify + PostgreSQL API. Holds all secrets. Auth, reports, moderation, sources, notifications, statistics, retention. |
| `apps/web` | Next.js 16 responsive web app (alerts, map, report, guidance, history, settings, account, moderation, listening). |
| `apps/mobile` | Expo SDK 58 app (iOS and Android) with expo-router: the same journeys except moderation. |
| `docs/` | Architecture, data model, privacy, security, sources, moderation, acoustic feature, stage log. |

## Requirements

- Node.js 22+, pnpm 10+
- PostgreSQL 14+ (16 tested)
- For the mobile app: Expo tooling; an iOS simulator / Android emulator or a device. The optional listening feature needs a **development build** (it uses a native audio module), not Expo Go.

## Set-up

```bash
pnpm install
cp .env.example apps/api/.env        # then fill in values; generate secrets with: openssl rand -hex 32
createdb ddec && createdb ddec_test  # or create them with your own PostgreSQL user
pnpm db:migrate
pnpm db:seed-demo                    # fictional demo regions, alerts, reports and guidance
```

## Run

```bash
pnpm dev:api      # http://localhost:4000  (migrates, seeds demo data if DEMO_MODE_ENABLED=true, syncs sources every 5 min)
pnpm dev:web      # http://localhost:3000  (proxies /api to the API so the session cookie stays httpOnly + SameSite=Strict)
pnpm dev:mobile   # Expo dev server; set EXPO_PUBLIC_API_URL to an address your device can reach (e.g. http://192.168.x.y:4000)
```

Moderators: create a normal account, then `pnpm --filter @ddec/api create-moderator someone@example.org`.
Retention job (run daily, e.g. from cron): `pnpm --filter @ddec/api retention`.

## Tests

```bash
pnpm --filter @ddec/shared test      # unit tests: aggregation, verification, validation, location minimisation, demo labels, acoustic heuristic
pnpm --filter @ddec/api test         # API integration tests against TEST_DATABASE_URL (reset on each file)
pnpm --filter @ddec/web test         # component tests (status labels, map table, guidance, stale states)
PW_CHROME_PATH=/usr/bin/google-chrome pnpm --filter @ddec/web e2e   # essential web journeys in a real browser (or `npx playwright install chromium` first)
pnpm typecheck                       # all packages, including mobile
pnpm --filter @ddec/mobile bundle:check   # bundles iOS + Android JS to catch build errors
pnpm check:secrets                   # heuristic scan for committed secrets / client-side secret use
```

See [docs/STAGES.md](docs/STAGES.md) for what was run at each stage and the current results.

## Demo mode

With `DEMO_MODE_ENABLED=true`, two fictional regions ("Northvale" and "Eastmarch") are available. Every demo alert, report, guidance item, source and statistic is flagged `isDemo`, prefixed `[DEMO]`, and shown with a hatched/dashed "Demonstration data (fictional)" badge and a page-wide banner. Demo zone centroids sit in the open ocean so no real location can ever match them. With demo mode off, demo data is never served.

If no authorised live source is configured and the user is not in a demo region, the app says **"Live alerts unavailable"** and shows the bundled general guidance.

## Needs an official source or human validation before real use

- **Live alerts**: no real source is configured. Each source must be authorised, its provenance documented and its areas mapped to zones (see [docs/SOURCES.md](docs/SOURCES.md)).
- **Real regions and zones**: only fictional regions exist. Real zones must be broad (district-sized or larger) and agreed with local partners.
- **Safety guidance**: the bundled guidance is generic civil-protection advice marked *"not yet validated by a competent organisation"*. It must be reviewed or replaced per country before release.
- **Moderation**: confirming a report requires a trained human moderator and a reference to a competent source. Moderator recruitment, training and duty of care are out of scope for the code.
- **Push notifications**: preferences, rate limits and delivery logging exist; a push provider (e.g. Expo push, Web Push) must be configured and its privacy terms reviewed.
- **Account recovery email**: the dev mailer sends nothing. Configure a real mail transport.
- **Acoustic feature**: experimental and unvalidated. See [docs/ACOUSTIC.md](docs/ACOUSTIC.md) before enabling it in any release.
- **Mobile device testing**: the mobile app type-checks and bundles for iOS and Android, but it has not been run on devices or simulators in this environment.
