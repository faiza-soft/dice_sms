# 14 — Security Documentation

Status legend used throughout: **Implemented** · **Partial** · **Not Implemented (action required)**.

## 14.1 Input Validation — Implemented

Every session-API endpoint runs through a global `ValidationPipe` (`whitelist: true, forbidNonWhitelisted: true, transform: true`) — unknown fields are rejected (400), not silently dropped or coerced. Every DTO declares explicit `class-validator` constraints (see `09-api-documentation.md` for the exact rules per endpoint).

## 14.2 Authentication Security — Partial

- Implemented: argon2 password hashing, httpOnly/`sameSite: lax` session cookie, independent dual JWT verification (frontend UX layer + backend enforcement layer) — full detail in `10-authentication-authorization.md`.
- Not implemented: email verification on signup, 2FA, maximum password length cap, dedicated brute-force throttling on `/auth/login` (it only benefits from the global 120 req/min/IP limit, which is too generous to meaningfully slow a targeted credential-stuffing attempt).

## 14.3 Authorization — Implemented (server-side, not just UI)

`JwtAuthGuard` and `RolesGuard` + `@Roles('admin')` guard every sensitive route server-side. The legacy API uses a completely separate `ApiKeyGuard` — the two auth mechanisms are designed to never cross-authenticate (RES-006). See `04-user-roles-permissions.md` §4.3 for the full restricted-actions list.

## 14.4 Password Security — Implemented (with one gap)

argon2 hashing, minimum 8 characters. **Gap**: no maximum length — an extremely long password could be used for a trivial hashing-cost DoS. **Action Required**: add a max-length cap (e.g. 128 chars).

## 14.5 Rate Limiting & Abuse Prevention — Partial

- Implemented: global `ThrottlerModule` (120 req/min/IP) on every route including the legacy API; per-account concurrent-rental limit (default 20, `RentalsService.create`, enforced before any provider call).
- **Action Required**: dedicated, tighter rate limits on `/auth/login`, `/auth/signup`, and `/wallet/transfer` specifically — these are the highest-value targets for credential stuffing, spam-account creation, and balance-drain attempts.

## 14.6 CORS — Implemented

`main.ts` builds its allowlist from the `CORS_ORIGIN` environment variable (comma-separated) and calls `app.enableCors({ origin: corsOrigins, credentials: true })`. In production (`NODE_ENV=production`), the application **refuses to boot** if `CORS_ORIGIN` is unset, rather than silently falling back to a permissive default — a missing configuration value fails loudly instead of quietly reopening this gap. Local development falls back to `http://localhost:3001` when unset.

## 14.7 CSRF — Not Applicable / Not Implemented

The session cookie is `sameSite: lax`, which provides meaningful CSRF mitigation for the common case (cross-site `<form>` POSTs and cross-site script-initiated requests are blocked by the browser). No additional CSRF token mechanism is implemented. **Clarification Required (C-12)**: confirm whether `sameSite: lax` alone is an accepted mitigation for this application's risk profile, or whether an explicit CSRF token is required (relevant primarily if `sameSite: none` is ever needed for a cross-origin embed scenario).

## 14.8 Secure HTTP Headers — Implemented

`helmet()` applied globally in `main.ts` — standard baseline headers (`X-Content-Type-Options`, `X-Frame-Options`, etc.), no custom overrides needed at current scale.

## 14.9 Injection Protection — Implemented (structural)

All database access goes through Prisma — no raw SQL string concatenation exists anywhere in the codebase, so classic SQL injection is structurally not possible in the current code. **Standing rule**: if a future feature ever needs `$queryRaw`, it must use parameterized placeholders, never string interpolation.

## 14.10 File Upload Security — Not Applicable

No file upload feature exists in the current scope (§1.6). When one is added, this document must be updated with allowed MIME types, max size, storage location/ACL, and public-serving rules — none of that is defined here because no such feature exists to define it for.

## 14.11 Secret Management — Partial

- Implemented: `.env` is gitignored; `.env.example` ships placeholder values only; API keys for the legacy API are SHA-256-hashed, never stored recoverable.
- **Action Required**: `docker-compose.yml`'s development defaults (`dev-secret-change-me`, `odosms_dev_password`) must never reach a production environment. Every secret (`JWT_SECRET`, `DATABASE_URL` credentials, payment gateway keys, provider API keys) must be replaced with real, rotated values sourced from a proper secret manager at deploy time — tracked as a mandatory line item in `30-production-readiness-checklist.md`.

## 14.12 Webhook Security — Implemented

The deposit webhook (API-021) verifies an HMAC-SHA512 signature over the **raw** request body (`main.ts`'s `rawBody: true` option, so the exact bytes the gateway signed are what gets verified — not a re-serialized copy of the parsed JSON) before trusting any payload. An attacker cannot forge a "payment finished" callback without the IPN secret.

## 14.13 API Abuse Prevention — Partial

Concurrency limit (BR-022) and global rate limiting cover the obvious cases. No anomaly/fraud detection exists (§1.6 — deferred).

## 14.14 Sensitive Data Protection — Implemented

API responses are hand-shaped DTOs (`RentalsService.toDto`, `AuthService.me`, etc.) — `passwordHash` and `apiKeyHash` are never requested in any Prisma `select`/mapping that reaches a client response, so they cannot be accidentally serialized out. One noted lower-severity item: a transaction's full `meta` JSON (which can include a counterparty's email on a transfer) is returned as-is via `GET /wallet` — acceptable since it is the requesting user's own data.

## 14.15 Audit Logging — Implemented

Every state-changing admin action (service create/update, user balance/ban/limit adjustment, provider active-status toggle) writes an `AdminAuditLog` row recording the acting admin's id, the action name, the target entity, and the change payload (BR-050, BR-051, `AdminAuditService`).

## 14.16 Consolidated Action List Before Production

1. Set a real `CORS_ORIGIN` in the production environment (code-level fix already shipped, §14.6).
2. Replace every dev-default secret with real, rotated production values (§14.11).
3. Add dedicated rate limits on `/auth/login`, `/auth/signup`, `/wallet/transfer` (§14.5).
4. Decide on email verification requirement (§14.2, Clarification).
5. Cap maximum password length (§14.4).
6. Decide on CSRF token requirement, if any (§14.7, Clarification).

Cross-reference: `30-production-readiness-checklist.md` restates the blocking subset of this list as sign-off gates.
