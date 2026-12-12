# Stage log

Environment used: Node 22, pnpm 10.28, PostgreSQL 16, Chrome for Playwright. Date: 2026-12-12.

## 1. Inspect repository, propose architecture
- No repository existed for the project; a new monorepo was created. Architecture and cautious defaults: [ARCHITECTURE.md](ARCHITECTURE.md), [PRIVACY.md](PRIVACY.md).

## 2. Cross-platform skeleton and navigation
- Files: root `package.json`, `pnpm-workspace.yaml`, `.npmrc`, `tsconfig.base.json`, `.env.example`, `.gitignore`; `packages/shared/*`; `apps/api/{package.json,src/app.ts,src/server.ts,src/config.ts,src/db.ts,src/migrate.ts,migrations/001_initial.sql}`; `apps/web/{next.config.ts,src/app/layout.tsx,src/components/Nav.tsx,Shell.tsx}`; `apps/mobile/{app.json,metro.config.js,src/app/_layout.tsx,src/app/(tabs)/_layout.tsx}`.
- Commands: `pnpm install`, `pnpm dev:api`, `pnpm dev:web`, `pnpm dev:mobile`.
- Checks: typecheck of all packages; API smoke test with curl (meta, alerts, map, stats).

## 3. Home screen, region selection, demo mode
- Files: `packages/shared/src/{demo.ts,guidance.ts,i18n.ts,freshness.ts}`, `apps/api/src/{seed.ts,seed-demo.ts,services/regionGuidance.ts,services/alertSources.ts}`, web `app/{page.tsx,onboarding/page.tsx,settings/page.tsx}`, `components/{AlertCard,RegionPicker,DemoBanner,States}.tsx`, mobile `(tabs)/index.tsx`, `onboarding.tsx`, `(tabs)/settings.tsx`.
- Checks: demo alerts flagged and labelled; "Live alerts unavailable" when no source and no demo region.

## 4. Alerts and aggregated map
- Files: `packages/shared/src/aggregation.ts`, `apps/api/src/services/statistics.ts`, web `app/map/page.tsx`, `components/ZoneGrid.tsx`, mobile `(tabs)/map.tsx`, `components/ZoneGrid.tsx`.
- Checks: k-threshold, delay, bucketing, no coordinates in output (unit + API tests).

## 5. Private reporting and moderation
- Files: `apps/api/src/services/{reports.ts,moderation.ts,auth.ts}`, `lib/{jpeg.ts,crypto.ts,audit.ts}`, web `app/{report,moderation,account}/page.tsx`, `lib/photo.ts`, mobile `(tabs)/report.tsx`, `account.tsx`, `lib/photo.ts`.
- Checks: access control, duplicates, rate limits, metadata stripping, self-moderation refused, source reference required.

## 6. Guidance, notifications, statistics
- Files: `apps/api/src/services/{notifications.ts,retention.ts}`, web `app/{guidance,history}/page.tsx`, `components/GuidanceList.tsx`, mobile `(tabs)/{guidance,history}.tsx`.
- Checks: per-category preferences, hourly cap, retry and failure recording; suppressed weekly statistics excluding the current week.

## 6b. Optional on-device acoustic cue (added on request)
- Files: `packages/shared/src/acoustic.ts`, `apps/api/migrations/002_acoustic_cue_category.sql`, web `app/listen/page.tsx`, mobile `listen.tsx`, `app.json` (mic permission text, no background audio). Details: [ACOUSTIC.md](ACOUSTIC.md).

## 7. Tests and documentation
| Suite | Command | Result |
| --- | --- | --- |
| Shared unit tests | `pnpm --filter @ddec/shared test` | 42 passed |
| API integration (PostgreSQL) | `pnpm --filter @ddec/api test` | 44 passed |
| Web component tests | `pnpm --filter @ddec/web test` | 8 passed |
| Web journeys (Playwright, production build, real API + DB) | `pnpm --filter @ddec/web e2e` | 7 passed |
| Typecheck | `pnpm typecheck` | all 4 packages pass |
| Mobile bundles | `expo export --platform android` / `ios` | both compile |
| Secrets scan | `pnpm check:secrets` | clean |

Bugs found by the tests and fixed: the guidance endpoint returned 500 (untyped SQL parameter), and retention skipped user reports in demo regions.

Not tested here: the mobile app on real devices or simulators, push delivery, email delivery, and the acoustic heuristic on real-world recordings.
