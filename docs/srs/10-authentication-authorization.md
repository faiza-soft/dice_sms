# 10 — Authentication & Authorization Documentation

## 10.1 Registration

Handled by API-001. Password minimum 8 characters (`class-validator` `@MinLength(8)`), no maximum length currently enforced (**Clarification Required — see `14-security.md` action item**). Password is hashed with **argon2** before storage (`AuthService.signup`); the plaintext password is never logged or persisted.

## 10.2 Login

Handled by API-002. On success, a JWT is signed (`@nestjs/jwt`, `JwtModule.registerAsync`) with payload `{ sub: userId, email, role }` and a 7-day expiry (`signOptions: { expiresIn: '7d' }`). Login rejects with an identical error message for "no such email" and "wrong password" (401, "Invalid email or password") to avoid leaking which emails are registered.

## 10.3 Session Storage & Transport

- The JWT is delivered to the frontend as `accessToken` in the response body when calling the backend directly.
- The **frontend's own** `/api/auth/login` and `/api/auth/signup` Route Handlers wrap this: they call the backend, then set the token as an **httpOnly, `sameSite: lax`** cookie named `odosms_token` (7-day `maxAge`, `secure: true` automatically once `NODE_ENV=production`). Client-side JavaScript in the browser never has access to this cookie's value.
- The frontend's server-side code (`apps/frontend/src/lib/serverApi.ts`) reads this cookie and forwards it as an `Authorization: Bearer` header when calling the backend on the user's behalf — the browser itself never calls the backend directly for authenticated requests.

## 10.4 Session Verification — Two Independent Checks

| Layer | Mechanism | Purpose |
|---|---|---|
| Frontend | `apps/frontend/src/proxy.ts` — verifies the JWT with the `jose` library (edge-compatible) against `JWT_SECRET` | UX only: redirect to `/login` (or away from `/admin`) before a protected page even renders. **Not a security boundary.** |
| Backend | `JwtAuthGuard` (wraps Passport's JWT strategy, `JwtStrategy.validate`) against the same `JWT_SECRET` | **The actual security boundary.** Re-checked on every single protected request, independent of what the frontend did. |

Both layers must use the identical `JWT_SECRET` value — this is a hard operational requirement (see `19-environment-configuration.md`).

## 10.5 Password Reset / Email Verification

**TBD / Clarification Required (C-10)**: Neither flow is implemented in the backend. `/forgot-password` and `/reset-password` exist only as unconnected frontend UI stubs. No `AuthService` method exists for either. Confirm before public launch whether these are release-blocking.

## 10.6 Two-Factor Authentication

Not implemented. Not currently in scope (§1.6).

## 10.7 Refresh Token Model

There is no separate refresh-token entity or endpoint pattern. `POST /auth/refresh` (API-004) requires a **still-valid** JWT and re-issues a new one with a fresh 7-day expiry (sliding-session pattern) — it is not a classic long-lived-refresh/short-lived-access-token pair. **Clarification Required (C-11)**: confirm whether a true refresh-token model (separate long-lived token, shorter-lived access token) is required, or the current sliding-session approach is approved.

## 10.8 Role-Based Access Control (RBAC)

- Role is **not** a stored `User` column — it is computed at login/signup time from the `ADMIN_EMAILS` environment variable (BR-060). This means: (a) promoting/demoting a user requires an env change plus that user's next login/refresh, not an instant effect; (b) the JWT payload's `role` claim is a snapshot at issuance time, so a role change does not retroactively affect an already-issued token until it is refreshed or expires.
- `RolesGuard` reads the `@Roles('admin')` metadata (set via the `AdminOnly()` composite decorator: `applyDecorators(UseGuards(JwtAuthGuard, RolesGuard), Roles('admin'), ApiBearerAuth())`) and compares it against `request.user.role` (populated by `JwtAuthGuard`/`JwtStrategy`). A mismatch throws `403 Forbidden`.

## 10.9 API Key Authentication (Legacy API Only)

- Generated via API-005. Format: `odosms_` + 24 random bytes as hex.
- Only the SHA-256 hash is stored (`User.apiKeyHash`, unique-indexed) — chosen deliberately over argon2 because API keys are high-entropy random tokens (not user-chosen low-entropy passwords), so a fast deterministic hash enabling O(1) exact-match lookup is appropriate (see code comment in `AuthService.hashApiKey`).
- `ApiKeyGuard` reads `request.query.api_key`, hashes it, looks up the matching user, rejects with `401 BAD_KEY` if none found or `401 BANNED` if the matched user `isBanned`. On success, the full `User` row is attached to the request as `request.odoUser`, retrieved in controllers via the `CurrentApiUser()` decorator.
- **A JWT can never authenticate a legacy-API call, and an API key can never authenticate a session-API call** — the two guards are never combined on the same route (RES-006).

## 10.10 Logout

The frontend's `/api/auth/logout` route clears the `odosms_token` cookie. There is **no backend session-invalidation** — the underlying JWT remains cryptographically valid until its natural 7-day expiry even after the cookie is cleared client-side (see Clarification C-07 in `05-system-workflow.md`).

## 10.11 Authorization Failure Responses (summary)

| Scenario | HTTP Status | Body |
|---|---|---|
| No/invalid/expired JWT on a session-guarded route | 401 | Standard Nest unauthorized response |
| Valid JWT, wrong role, on an admin route | 403 | Standard Nest forbidden response |
| Missing/invalid API key on the legacy route | 401 | `BAD_KEY` |
| Banned user, JWT-guarded route | n/a — banned users are rejected at login (BR-061), not per-request; an already-issued token for a since-banned user is **not** independently rejected on each request (Clarification C-04) |
| Banned user, legacy-API route | 401 | `BANNED` (this check *is* re-verified per request via `ApiKeyGuard`, unlike the JWT path) |
