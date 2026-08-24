# odoSMS — Security Requirements

Status legend: ✅ Implemented and verified · ⚠️ Partially implemented / needs hardening · ❌ Not implemented — required before production.

---

## 1. Input Validation

✅ Every NestJS endpoint runs through a global `ValidationPipe` (`main.ts`) with `whitelist: true, forbidNonWhitelisted: true, transform: true` — unknown fields are rejected outright, not silently dropped or coerced. Every DTO (`SignupDto`, `CreateRentalDto`, `TransferDto`, etc.) declares explicit `class-validator` constraints.

## 2. Authentication

- ✅ Passwords hashed with **argon2** (`AuthService.signup/login`) — never stored or logged in plaintext.
- ✅ Sessions are JWTs (7-day expiry), delivered to the frontend as an **httpOnly, `sameSite: lax`** cookie (`odosms_token`) — never exposed to client-side JS. `secure: true` is enforced automatically once `NODE_ENV=production`.
- ✅ The frontend's `proxy.ts` and the backend's `JwtAuthGuard` verify the **same** JWT independently, against the same `JWT_SECRET` — the frontend check is a UX convenience (redirect before a page even renders), not the security boundary. The backend re-checks every protected request regardless.
- ❌ **No email verification on signup yet.** Any email string is accepted at account creation. Required before production if account takeover / spam-signup risk matters for the business model (referral abuse, free-tier abuse).
- ❌ **No 2FA.** Not required for MVP; revisit if admin accounts need a higher bar.
- ⚠️ No brute-force-specific throttling on `/auth/login` — it only benefits from the global 120 req/min-per-IP limit (see §4), which is too generous to meaningfully slow a targeted password-guessing attempt. Add a tighter per-account or per-IP limit on `/auth/login` specifically before production.

## 3. Authorization

- ✅ Enforced **server-side**, not just in the UI: `JwtAuthGuard` (any logged-in user) and `RolesGuard` + `@Roles('admin')` (admin-only) guard every sensitive NestJS route. The `AdminOnly()` composite decorator (`auth/decorators/admin-only.decorator.ts`) is applied to every `/admin/*` controller.
- ✅ The legacy sms-activate-compatible API (`/stubs/handler_api.php`) uses a **separate** guard (`ApiKeyGuard`) — a JWT session can never be used there, and an API key can never be used against the JWT-guarded routes. The two auth mechanisms don't cross-authenticate by design.
- ⚠️ **Role is not a stored column** — it's derived at login/signup time from `ADMIN_EMAILS` (comma-separated env var). This is an intentional MVP bootstrap (see `auth.service.ts` comment) but means promoting/demoting an admin requires an env change + that user's next login, not a live action. `/admin/settings` → real admin-management UI is Phase 2 (`DASHBOARD_PLAN.md` §B9) — track this as a known limitation, not a bug.

## 4. Rate Limiting & Abuse Prevention

- ✅ Global `ThrottlerModule` (120 requests/min/IP) applied as an `APP_GUARD`, covering every endpoint including the legacy API.
- ✅ Per-account concurrent-rental limit (`User.rentalLimit`, default 20) enforced in `RentalsService.create` before any provider call is made.
- ❌ No stricter limit on `/auth/login`, `/auth/signup`, or `/wallet/transfer` specifically — these are the highest-value targets for credential stuffing / spam accounts / balance-drain attempts and deserve tighter, dedicated throttling before production.

## 5. CORS

✅ **Fixed.** `main.ts` now builds its allowlist from `CORS_ORIGIN` (comma-separated) and calls `app.enableCors({ origin: corsOrigins, credentials: true })` — no more wide-open default. In production (`NODE_ENV=production`), the app **refuses to boot** if `CORS_ORIGIN` isn't set, rather than silently falling back to permissive — a missing env var now fails loudly instead of quietly shipping this exact gap again. Local dev still defaults to `http://localhost:3001` when unset. Remaining action: set the real `CORS_ORIGIN` value (the production frontend domain) in the production secret store — see `PRODUCTION_RELEASE_CHECKLIST.md` §2.

## 6. Secure HTTP Headers

✅ `helmet()` applied globally in `main.ts` — sets the standard baseline (`X-Content-Type-Options`, `X-Frame-Options`, etc.) with no custom overrides needed at MVP scale.

## 7. Injection Protection

✅ All database access goes through **Prisma** — no raw SQL string concatenation anywhere in the codebase, so classic SQL injection is structurally not possible in the current code. If a future feature ever needs `$queryRaw`, it must use parameterized placeholders, never string interpolation — call this out explicitly in that PR's review.

## 8. File Upload Security

Not applicable yet — no file upload feature exists in the MVP. When one is added (e.g. KYC documents, dispute evidence), this document must be updated with: allowed MIME types, max size, storage location/ACL, and whether uploaded files are ever served publicly.

## 9. Password Security

✅ argon2 hashing, minimum 8 characters enforced via `class-validator` (`SignupDto`). No maximum-length cap currently set — add one (e.g. 128 chars) to prevent a trivial DoS via extremely long password hashing.

## 10. Secret Management

- ✅ `.env` is gitignored; `.env.example` ships only placeholder values. `docker-compose.yml` supplies working **development** defaults (`dev-secret-change-me`, `odosms_dev_password`) inline — this is correct for local dev but:
- ❌ **These dev defaults must never reach production.** `JWT_SECRET`, `DATABASE_URL` credentials, `NOWPAYMENTS_API_KEY`/`NOWPAYMENTS_IPN_SECRET`, and every provider API key must be replaced with real, rotated secrets injected via the production host's secret manager (not committed anywhere, not left as compose defaults) — tracked as a mandatory line item in `PRODUCTION_RELEASE_CHECKLIST.md`.
- ✅ API keys for the legacy API are **sha256-hashed** before storage (`AuthService.hashApiKey`) — the raw key is shown to the user exactly once and is not recoverable from the database, matching how the JWT secret and password hash are handled.

## 11. Webhook Security

✅ The NOWPayments deposit webhook (`WalletController.handleWebhook`) verifies an HMAC-SHA512 signature over the **raw request body** (`main.ts`'s `rawBody: true`) before trusting any payload — an attacker cannot forge a "payment finished" callback to credit their own balance without the IPN secret.

## 12. Sensitive Data Exposure

- ✅ API responses are hand-shaped DTOs (`RentalsService.toDto`, `AuthService.me`, etc.) — `passwordHash` and `apiKeyHash` are never accidentally serialized back to a client, since they're not requested in any Prisma `select`/mapping that reaches an API response.
- ⚠️ Full transaction `meta` JSON (which can include email addresses on transfers) is returned as-is to the owning user via `/wallet` — acceptable since it's the user's own data, but keep this in mind if `meta` ever grows to include anything more sensitive.

---

## Action items before production (see also `PRODUCTION_RELEASE_CHECKLIST.md`)

1. ~~Restrict CORS to the real frontend origin(s).~~ Done in code (§5) — only the real production `CORS_ORIGIN` value still needs to be set at deploy time.
2. Replace every dev-default secret with real, rotated production values.
3. Add dedicated rate limits on `/auth/login`, `/auth/signup`, `/wallet/transfer`.
4. Add email verification on signup (if the business requires it before launch — currently a judgment call, not a hard blocker for a crypto-deposit-gated MVP).
5. Cap maximum password length.
