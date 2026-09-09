# Security Documentation

Status legend: ✅ Implemented and verified in code · ⚠️ Partially implemented / needs hardening · ❌ Not implemented.

## Authentication

- ✅ Passwords hashed with **argon2** (`AuthService.signup`/`login`) — never stored or logged in plaintext.
- ✅ Sessions are JWTs (7-day expiry) in an **httpOnly, `sameSite: lax`** cookie — never readable by client-side JS. `secure: true` auto-enforced once `NODE_ENV=production`.
- ✅ **Session revocation** — `User.tokenVersion`, bumped on logout/password-reset, checked against the live database on every guarded backend request. Old tokens stop working immediately, not just at their 7-day natural expiry.
- ✅ **2FA (emailed one-time code)** — a 6-digit code emailed on login when enabled (`AuthService.issueAndSendTwoFactorCode`/`consumeTwoFactorCode`, `TwoFactorCode` model), not TOTP — replaced the original authenticator-app design; the `otplib` dependency is an unused leftover from that.
- ✅ **Google OAuth** — ID token verified server-side (signature + audience), never trusted from the client alone.
- ✅ **Dedicated rate limit on `/auth/login`** (`@Throttle({ limit: 10, ttl: 60_000 })`, `auth.controller.ts`) — tighter than the global 120/min/IP default, specifically to slow a targeted credential-stuffing attempt against one account.

## Authorization

- ✅ Enforced **server-side** on every request — `JwtAuthGuard` + `RolesGuard` + `@Roles(...)`, re-checking the live database, not just the UI. See [`../02-business/permissions.md`](../02-business/permissions.md) for the full matrix.
- ✅ The legacy API uses a **completely separate** guard (`ApiKeyGuard`) — the two auth mechanisms never cross-authenticate.
- ⚠️ Role is not purely a database column — `ADMIN_EMAILS` (env var) is a permanent break-glass admin fallback layered on top of `User.role`. Intentional (so a bad DB state can never fully lock out the deployment operator), but worth knowing operationally.

## Input Validation

- ✅ Every endpoint runs through a global `ValidationPipe` (`whitelist: true, forbidNonWhitelisted: true, transform: true`) — an unrecognized field is rejected outright, not silently dropped.

## Injection Protection

- ✅ All database access is through Prisma — no raw SQL string concatenation exists anywhere in the codebase, so classic SQL injection is structurally not possible in the current code.

## CORS

- ✅ `main.ts` builds its allowlist from `CORS_ORIGIN` (comma-separated). **In production, the app refuses to boot if `CORS_ORIGIN` is unset** — a missing env var fails loudly rather than silently falling back to permissive. Local dev defaults to `http://localhost:3001`.

## CSRF

- ✅ The frontend's own `/api/*` layer checks `Origin`/`Referer` against the app's own origin for every non-safe method — see [`../06-frontend/data-flow.md`](../06-frontend/data-flow.md).

## Secure Headers

- ✅ `helmet()` applied globally on both the backend and the mobile-bff.

## Rate Limiting

- ✅ Global `ThrottlerModule` (120 req/min/IP) on every endpoint.
- ✅ Per-account concurrent-rental limit enforced before any provider call is made.
- ✅ Dedicated, tighter limits on `/auth/login` (10/min), `/auth/signup` (5/min), and `/wallet/transfer` (10/min) — the highest-value targets for credential stuffing, spam signups, and balance-drain attempts — plus several other sensitive auth endpoints (`forgot-password`, `2fa/*`, `reset-password`).

## Webhook Security

- ✅ The NOWPayments deposit webhook verifies an HMAC-SHA512 signature over the **raw** request body before trusting any payload. See [`../05-api/webhooks.md`](../05-api/webhooks.md).

## Secrets Management

- ✅ `.env` is gitignored; `.env.example` ships only placeholders.
- ⚠️ `docker-compose.yml` supplies **working development defaults inline** (`dev-secret-change-me`, `odosms_dev_password`) — correct for local dev, but these must never reach production. `JWT_SECRET` explicitly throws at boot if left at its default value in production (both backend and frontend check this).
- ✅ API keys and password-reset/email-verification tokens are hashed at rest (sha256/argon2 respectively) — the raw value is shown once and never recoverable from the database afterward.

## Sensitive Data Exposure

- ✅ API responses are hand-shaped — `passwordHash`/`apiKeyHash`/`twoFactorSecret` are never returned in any endpoint's response (verified: no controller/service selects and returns these columns as-is).
- ⚠️ `Transaction.meta` (JSON, can include a transfer counterparty's email) is returned as-is to the owning user's own wallet view — acceptable since it's the user's own data, worth keeping in mind if `meta` ever grows to include something more sensitive.

## File Upload Security

**Not applicable — no file upload feature exists.** Blog cover images are stored as a URL string (`coverImageUrl`), not an uploaded file; there is no upload endpoint or storage-provider integration in the codebase.

## Action Items Before Production

1. Replace every dev-default secret (`JWT_SECRET`, DB password, `NOWPAYMENTS_API_KEY`/`IPN_SECRET`, `GOOGLE_CLIENT_ID`) with real, rotated production values.
2. Decide whether email verification should gate any feature (currently informational only — see [`../05-api/authentication.md`](../05-api/authentication.md)).

Done: dedicated, tighter rate limits on `/auth/login`, `/auth/signup`, `/auth/forgot-password`, `/auth/reset-password`, `/wallet/transfer` (`@Throttle()` overrides — see `auth.controller.ts`/`wallet.controller.ts`). `.env.example`'s stale `POSTMARK_API_KEY` reference is fixed — it now lists `GMAIL_USER`/`GMAIL_APP_PASSWORD`, matching what the code actually reads.
