# API Authentication

## Session-Based Auth (Core REST API)

**Login**

```
POST /auth/login
Content-Type: application/json

{ "email": "user@example.com", "password": "...", "code": "123456" }
```
`code` is only required if the account has 2FA enabled; omitting it on such an account returns `401 { "message": "TWO_FACTOR_REQUIRED" }`.

**On success**, the backend returns `{ accessToken, user: { id, email, role } }`. The **frontend's own** `/api/auth/login` route (not the backend directly) is what the browser actually calls — it forwards to the backend, then sets `accessToken` as an **httpOnly, `sameSite: lax`** cookie named `odosms_token` (`secure: true` automatically once `NODE_ENV=production`). The raw token is never exposed to client-side JavaScript.

**JWT payload:**
```json
{ "sub": "<user id>", "email": "...", "role": "user|staff|admin", "tokenVersion": 0, "iat": ..., "exp": ... }
```
7-day expiry. Signed with `JWT_SECRET` — **must be identical** across the backend, frontend (`proxy.ts`), and mobile-bff, since all three verify tokens issued by the backend.

**Session invalidation:** `User.tokenVersion` is bumped on logout or password reset. Every JWT carries the `tokenVersion` it was signed with; the backend's `JwtStrategy` looks this up against the live database row on every request and rejects a mismatch — so a stolen or old token stops working immediately, without needing a server-side session store. The frontend's edge middleware (`proxy.ts`, via `jose`) does **not** perform this database check — it only verifies the signature — so a revoked-but-still-signature-valid token can pass the frontend gate but will be rejected by every real backend API call.

**Refresh:** `POST /auth/refresh` (requires a currently-valid session) re-issues a fresh token, re-deriving role and ban status from the database rather than trusting the old payload — so a role change or ban takes effect even mid-session for a client that refreshes.

## Google OAuth

```
POST /auth/google
{ "idToken": "<Google ID token, obtained client-side via Google Identity Services>" }
```
The backend verifies the ID token's signature and audience server-side (`google-auth-library`, `OAuth2Client.verifyIdToken`) against `GOOGLE_CLIENT_ID`. On a verified, email-verified Google account, it finds or creates a matching `User` by email and issues a session identically to a password login. An account created this way gets a random, never-shared password hash (the column is required) — it can only ever be accessed via Google sign-in afterward, not by setting a password. Disabled entirely (the button doesn't render) until `NEXT_PUBLIC_GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_ID` are configured.

## Two-Factor Authentication (TOTP)

1. `POST /auth/2fa/setup` (authenticated) → generates a TOTP secret, returns `{ secret, otpauthUrl }`. The frontend renders `otpauthUrl` as a QR code **entirely client-side** (`qrcode` npm package) — the secret is never transmitted anywhere except this one response.
2. `POST /auth/2fa/enable` with a `{ code }` from the user's authenticator app — verified with `±30s` clock-drift tolerance before 2FA is actually turned on (confirms the app is really working before committing).
3. `POST /auth/2fa/disable` requires the account password as confirmation.
4. Login then requires a valid `code` alongside email/password (see above).

## API Key (Legacy API)

```
GET /stubs/handler_api.php?action=getBalance&api_key=<key>
```
- Generated once, from the dashboard (`POST /auth/api-key/regenerate`), shown **in full exactly once** — only its sha256 hash is stored server-side afterward, matching the same pattern used for password hashes.
- Authenticates via `ApiKeyGuard`, completely separate from the JWT system — an API key is never accepted on a JWT-guarded route, and a JWT is never accepted on the legacy surface.
- A banned account's key is rejected (`BANNED`).

## Password Reset

```
POST /auth/forgot-password  { "email": "..." }
POST /auth/reset-password   { "token": "...", "newPassword": "..." }
```
Always responds identically whether or not the email exists (`"If an account with that email exists, a reset link has been sent."`) — prevents email enumeration. The reset token is single-use, hashed at rest, expires after 1 hour. Resetting a password also bumps `tokenVersion`, logging out every existing session on that account.

## Email Verification

```
POST /auth/verify-email  { "token": "..." }
```
Best-effort, sent automatically on signup — a failed send does not block account creation. The account is fully usable before verification; verifying is optional but recommended (no feature is gated behind it in the current build — **Requires confirmation** if the business wants to change this).
