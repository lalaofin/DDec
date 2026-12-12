# Security measures and their limits

No measure here makes the system invulnerable. This lists what is done, what it depends on, and what remains.

| Measure | Where | Depends on / limits |
| --- | --- | --- |
| Input validation on client and server (zod, shared schemas) | `packages/shared/src/schemas.ts`, all routes | Server is authoritative; clients only give early feedback. |
| Access control on every private route; other users' reports answer 404 | `requireAuth`/`requireRole`, `ReportService.getOwn` | Correct role assignment by operators. |
| Passwords hashed with scrypt (N=2^15); constant-ish login timing | `lib/crypto.ts` | Node's crypto; no breached-password check yet. |
| Opaque session tokens, stored as HMAC hashes; 30-day expiry; revoked on password reset and account deletion | `services/auth.ts` | `TOKEN_PEPPER` secrecy. No device/session list UI yet. |
| Web: httpOnly, Secure (prod), SameSite=Strict cookie via same-origin proxy; Origin check on state-changing cookie requests | `app.ts`, `next.config.ts` | HTTPS in production (terminate TLS at a proxy). |
| Mobile: token in Keychain/Keystore (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`) | `apps/mobile/src/lib/api.ts` | Device integrity. |
| Rate limits: 300 req/min/IP global, 10/min on auth; 5 reports/hour and 20/day per account; same-account duplicates refused | `app.ts`, `services/reports.ts` | Determined attackers with many accounts/IPs; add CAPTCHA or account age rules if abuse appears. |
| Errors never expose internals (generic 500, typed 4xx) | `setErrorHandler` | — |
| Secrets only in server env vars; `.env.example` has no values; `pnpm check:secrets` | `config.ts`, `scripts/` | Heuristic scan. |
| Helmet headers; web security headers (nosniff, no-referrer, DENY framing, Permissions-Policy) | `app.ts`, `next.config.ts` | CSP not yet configured. |
| Photo metadata stripped (client re-encode + server segment strip); moderator-only, audited, `no-store` | `lib/jpeg.ts`, moderation routes | Visible image content is not anonymised. |
| Audit log of sensitive actions without content | `lib/audit.ts` | Retained 365 days. |

## Known gaps before production

- Add a Content-Security-Policy and HSTS at the edge.
- Configure a real mail transport and push provider; review their data handling.
- Consider multi-factor auth for moderator/admin accounts and a two-person rule for confirmations.
- Run a dependency audit and an external security review.
- Back up and encrypt the database at rest; restrict operator access to reports and photos.
