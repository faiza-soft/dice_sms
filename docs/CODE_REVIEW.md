# odoSMS / DiceSMS — Full Code Review

_Senior-level review of the whole codebase (backend NestJS + frontend Next.js). Reviewed 2026-09-10 against `infra/mahbub` @ `d1850b0`._

## Scope & method

Read end-to-end: the backend's bootstrap, every domain module (auth, rentals, wallet, provider + adapters, admin, legacy-api, webhooks, events, mail, notifications, common), the crypto and pagination utilities, the Prisma layer; the frontend's proxy/middleware, the server-side API layer (`serverApi.ts`, `lib/auth.ts`, `lib/session.ts`), the Zustand stores, the 73 API route handlers, and a representative sample of the large `*Client.tsx` components.

## Verdict

This is a **mature, carefully-built codebase**, not a rescue job. It already does the things most projects at this stage don't: a CORS allowlist that fails loud when unset, `helmet`, a global exception filter, `ValidationPipe` with `whitelist`/`forbidNonWhitelisted`, session revocation via `tokenVersion` re-checked on every guarded request, AES-256-GCM encryption of provider credentials with a KDF and fail-loud key resolution, a genuinely thorough SSRF guard on outbound webhooks, race-safe money movement (conditional `updateMany`, Serializable transactions, provider calls kept outside the transaction), graceful RabbitMQ degradation, and 160 backend tests over the highest-risk logic. The inline comments capture *why* decisions were made, which is rare and valuable.

The findings below are therefore mostly **consolidation, consistency, and a few latent bugs** — not architectural failure. Nothing here is business logic that needs to change; every recommendation preserves current behaviour.

| Severity | Count | Theme |
|---|---|---|
| Critical | 0 | — |
| High | 3 | god-service, adapter duplication, 73× route-handler boilerplate |
| Medium | 8 | latent adapter bug, plaintext webhook secret, string-matched errors, missing timeouts, DNS-rebinding gap, silent frontend mutations, tsconfig strictness, store duplication |
| Low | 7 | stale comments/docs, dead code, minor consistency |

---

## High

### ~~H-1 · `auth.service.ts` is a 881-line god-service (~25 public methods)~~ (fixed)

**Where:** `apps/backend/src/auth/auth.service.ts`

**Update:** fixed — `auth.service.ts` is deleted entirely; its methods now live in `session.service.ts`, `two-factor.service.ts`, `password-reset.service.ts`, `email-verification.service.ts`, `api-key.service.ts`, and `profile.service.ts` (six services, no single core `AuthService` retained — `SessionService` ended up as the closest thing, holding `signup`/`login`/`loginWithGoogle`/`refresh`/`logout`), plus a plain-function `auth.helpers.ts` (`issueSession`, `roleOf`, etc.) so `SessionService` and `TwoFactorService` can share logic without injecting each other. `AuthController` now injects all six. Live-verified end-to-end (signup → login → me → refresh → logout → 2FA enable/verify/disable → API key regenerate → legacy API auth) against the dev stack.

**Observation:** one `@Injectable()` owns signup, login, the emailed-code 2FA flow (issue/resend/verify pending token), Google OAuth, JWT/session issuance, `refresh`, `logout`, `me`, profile updates, avatar upload, referral listing + validation, API-key generation and lookup, transfer-toggle, the full forgot/reset-password flow, email verification (by code and by link), 2FA enable/disable, and account deletion. That is at least six cohesive responsibilities in one file.

**Impact:** every one of those flows is harder to read, test, and change in isolation; the spec file is 624 lines mirroring the sprawl; a change to (say) the password-reset token lifetime forces a reviewer to reason about the whole surface.

**Recommendation (no behaviour change):** split along the natural seams, keeping `AuthService` as the login/session core and extracting collaborators it delegates to:
- `SessionService` — `issueSession`, `issuePendingTwoFactorToken`, `refresh`, `logout`, `roleOf` (JWT/token-version mechanics, the one place that mints tokens).
- `PasswordResetService` — `forgotPassword`, `resetPassword` (token model + enumeration-safety guarantee live together).
- `EmailVerificationService` — `verifyEmail`, `verifyEmailByCode`, `resendVerificationEmail`.
- `TwoFactorService` — `requestEnableTwoFactorCode`, `enableTwoFactor`, `disableTwoFactor`, `resendTwoFactorLoginCode`, `verifyTwoFactorLogin`.
- `ApiKeyService` — `regenerateApiKey`, `findByApiKey`.
- `ProfileService` — `me`, `updateProfile`, `updateAvatar`, `setTransfersEnabled`, `myReferrals`, `validateReferralCode`, `deleteAccount`.

The controller keeps the same routes; it just injects the narrower service. Move the corresponding `describe()` blocks into per-service specs. This is the single highest-leverage refactor in the repo.

### ~~H-2 · The four provider adapters duplicate credential resolution (and diverge on error handling)~~ (partially fixed)

**Where:** `sms-man.adapter.ts` `resolveToken()`, `tellabot.adapter.ts` `resolveCredentials()`, `getatext.adapter.ts` `resolveApiKey()`, plus `mock.adapter.ts`.

**Update:** the credential-resolution and axios-setup duplication is fixed — new abstract `base-http-provider.adapter.ts` (the second bullet's approach, not a separate `ProviderCredentialResolver` service) provides `createHttpClient()`, `resolveProviderCredentials()`, and `isConfiguredCredentialsLive()`; `sms-man`/`tellabot`/`getatext` all extend it (`mock.adapter.ts` makes no network calls and doesn't need it). Existing `tellabot`/`getatext` specs pass unmodified, plus new coverage for the shared logic (`sms-man` had none before). Live-verified via the admin "Verify" health check. **Not done:** the third bullet (per-call response schema validation) — malformed provider responses still flow through as `NaN`/`undefined` unchecked.

**Observation:** three adapters carry a near-identical block: `providerAccount.findUnique({ where: { providerName }, select: {...Encrypted} })` → `decryptSecret(..., resolveCredentialsEncryptionKey(config))` → env-var fallback → `throw new Error('… not configured …')`. The only real difference is single-key vs. user+key. `isCatalogLive()` is copy-pasted verbatim in the two adapters that implement it. Each adapter also re-creates its own `axios.create({ timeout: 10_000 })`.

Error handling has drifted: `sms-man` and `tellabot` inspect `data.error_code` on a 200 body; `getatext` now uses `validateStatus` and interprets the body centrally (fixed in `d1850b0`). Response parsing everywhere is `Number(data.balance)` / `String(data.request_id)` with no shape validation.

**Impact:** four places to keep in sync; a security-relevant change (e.g. key rotation semantics, adding a cache) has to be made and reviewed 3–4×; the divergent error handling means "why did the provider decline?" is answerable for one adapter and not the others.

**Recommendation (no behaviour change):**
- Extract a `ProviderCredentialResolver` service (inject `PrismaService` + `ConfigService`): `resolve(providerName, { keyEnvVar, userEnvVar? }): Promise<{ apiKey: string; user?: string }>`. Each adapter calls it; `isCatalogLive()` becomes `resolver.isConfigured(name)`.
- Introduce an abstract `BaseHttpProviderAdapter` that owns the shared `axios` instance (with `validateStatus`, the 10s timeout, and a single `unwrapError(status, data)` helper matching the one just added to `getatext`). Adapters override only the endpoint-specific methods.
- Add a thin response schema per call (zod, or hand-written type guards) so a malformed provider response is a clear typed error, not `NaN` flowing into `costCents`.

### ~~H-3 · 73 API route handlers are the same forwarding boilerplate~~ (fixed)

**Where:** `apps/frontend/src/app/api/**/route.ts` (73 files).

**Update:** fixed — 58 of the 73 files now call a shared `createProxyRoute({...})` factory (`apps/frontend/src/lib/proxyRoute.ts`) instead of hand-rolling the same body. The catch-all approach below was tried and rejected after reading all 73 files in full: several routes remap their frontend path to a different backend path (`/api/me` → `/auth/me`, `/api/webhooks` → `/webhooks/me`), `admin/settings` uses a different backend path per HTTP method on the same file, and query-string forwarding is inconsistent by design across routes — a catch-all would need the same per-route mapping data anyway, just harder to diff. Went with the factory alternative this section already named. File count is unchanged (that reduction was specific to the catch-all), but every pure-proxy file shrank to 3-8 lines and any cross-cutting change now touches one function instead of up to 59 files. The 15 files with real logic beyond forwarding are untouched.

**Observation:** the overwhelming majority are `proxyToBackend(\`/x${new URL(request.url).search}\`)` for GET and `readJsonBody` → null-check → `proxyToBackend('/x', { method, body })` for writes, with `[id]` routes adding `const { id } = await context.params`. `serverApi.ts` already abstracts the hard part (auth, timeout, error shaping); the route files add nothing but the path string.

**Impact:** 73 files to maintain; adding a header, a query-param passthrough rule, or a logging line is a 73-file change; genuine per-route logic (the auth routes that set cookies, `verify-health`, anything with real transformation) is lost in the noise.

**Recommendation (no behaviour change):** collapse the pure-proxy routes into one catch-all `src/app/api/[...path]/route.ts` that forwards to the backend, gated by an **explicit allowlist of forwardable path prefixes** (so it can't become an open proxy). Keep as dedicated files only the routes that do more than forward: `auth/*` (cookie setting), anything that reshapes a request/response. Net effect: ~60 files → 1, ~12 files stay. Alternative if a catch-all feels too broad: a `createProxyRoute({ path, methods })` factory that each `route.ts` calls in one line.

---

## Medium

### ~~M-1 · `SmsManAdapter.getStatus()` can never report `cancelled` (latent bug)~~ (fixed)

**Where:** `apps/backend/src/provider/adapters/sms-man.adapter.ts:117-127`

**Update:** fixed — the waiting branch now checks only `error_code === 'wait_sms'` (the documented "still waiting" signal); the `|| !data.sms_code` clause that made it always true is removed, so anything else falls through to `cancelled` as originally intended. Added `sms-man.adapter.spec.ts` (didn't exist before), covering all three `getStatus` branches.

```ts
if (data.sms_code) { return { status: 'received', ... } }
if (data.error_code === 'wait_sms' || !data.sms_code) { return { status: 'waiting', code: null } }
return { status: 'cancelled', code: null }; // unreachable
```

Line 2's `|| !data.sms_code` is always true once line 1 has returned, so **every non-code response maps to `waiting`** and the `cancelled` branch is dead. A number that SMS-Man has actually cancelled/expired on its side would be polled by `RentalPollingProcessor` until the rental hits its own `expiresAt` instead of being closed promptly.

**Impact:** currently latent (SMS-Man is `isActive: false`), but it's a real correctness bug the moment that provider is enabled.

**Recommendation:** map SMS-Man's real terminal states explicitly (its docs use `error_code` values like `wait_sms`, and status codes for cancelled/finished) and only fall through to `waiting` for the genuine "still waiting" code. Add the `cancelled` case to `sms-man.adapter.spec.ts`.

### ~~M-2 · `Webhook.secretHash` stores the signing secret in plaintext at rest~~ (fixed)

**Where:** `apps/backend/src/webhooks/webhooks.service.ts` (`generateSecret()` → `secretHash: secret`), column `Webhook.secretHash`.

**Update:** fixed — the column is now `Webhook.signingSecretEncrypted`, AES-256-GCM encrypted via the same `secret-cipher.ts` helper `ProviderAccount.apiKeyEncrypted` uses, decrypted only in `WebhooksService.findMineForDelivery()`.

**Observation:** the outbound-webhook HMAC signing secret is stored raw. The file's own comment says this matches "`ProviderAccount.apiKeyEncrypted` (also plaintext despite its name)" — **that comment is now stale**: provider credentials *are* AES-256-GCM encrypted (`admin-providers.service.ts` calls `encryptSecret`). So webhook secrets are the one class of at-rest secret *not* encrypted, and the justification for that is a comment that no longer holds.

**Impact:** a DB dump exposes every user's webhook signing secret, letting an attacker forge validly-signed `sms.received` payloads to that user's endpoint. Lower blast radius than a provider API key (no money), but it is a secret, and the inconsistency is the tell.

**Recommendation:** encrypt it with the existing `secret-cipher` helper (the value is already read back server-side only, so decrypt-on-use is fine — same pattern as the adapters). Rename the column to something honest (`signingSecretEncrypted`) in the same migration. Fix the stale comment.

### ~~M-3 · `LegacyApiController` maps errors by substring-matching exception messages~~ (fixed)

**Where:** `apps/backend/src/legacy-api/legacy-api.controller.ts:130-138`

**Update:** fixed — new `rentals/rental-error.ts` exports `RentalErrorCode` plus `RentalError`/`RentalNotFoundError` (thin `BadRequestException`/`NotFoundException` subclasses carrying a typed `.code`); every throw site in `rentals.service.ts` uses one now, keeping its exact original message text so the REST API's JSON error shape is unchanged. `mapRentalError()` switches on `.code`. Added `legacy-api.controller.spec.ts` (this controller had none before). Scoped to `RentalsService`/the legacy surface only — A-1's broader backend-wide convention (`WalletService`'s bare-string errors, etc.) is still open.

```ts
if (message.includes('MAX_PRICE_EXCEEDED')) return 'MAX_PRICE_EXCEEDED';
if (message.includes('NOT_ENOUGH_BALANCE')) return 'NO_BALANCE';
...
```

**Observation:** `RentalsService` throws `new BadRequestException('NOT_ENOUGH_BALANCE')` etc. — the code *is* the message. The legacy controller then reverse-engineers it with `.includes()`. Rename a code, or wrap the message, and the legacy surface silently starts returning `NO_NUMBERS` for everything.

**Impact:** brittle coupling between two layers via free-text; a refactor of `RentalsService` error messages breaks the sms-activate-compatible contract with no compile-time or test signal.

**Recommendation:** give `RentalsService` a small typed error — either a `RentalError extends BadRequestException` carrying a `code: RentalErrorCode` enum, or export the code constants and throw `new BadRequestException({ code: RentalErrorCode.NOT_ENOUGH_BALANCE })`. The REST controller and the legacy controller both switch on `err.code`. Delete `mapRentalError`'s string matching.

### ~~M-4 · `MailService` makes network calls with no timeout~~ (fixed)

**Where:** `apps/backend/src/mail/mail.service.ts` — `trySendViaPostmark` (`axios.post` to `api.postmarkapp.com`, no `timeout`), and the Gmail nodemailer transport that originally sat alongside it (no `connectionTimeout`/`greetingTimeout`/`socketTimeout`).

**Update:** fixed — a 10s `MAIL_TIMEOUT_MS` now applies to both the Postmark and the Resend `axios.post` calls (Gmail/nodemailer was later replaced with Resend, also an `axios.post` call, so the same single timeout constant now covers both rungs uniformly instead of needing separate nodemailer-transport options). Live-verified against the dev stack's real Gmail SMTP at the time of this fix. The doc's optional suggestion (moving mail off the request path onto a `MAIL_QUEUE`) is not done — bigger architectural change, out of this fix's scope.

**Observation:** every other outbound integration in this codebase (all provider adapters, `MerchantGatewayGateway`, `WebhookDeliveryService`, `serverApi.ts`) has an explicit 8–15s timeout. Mail is the exception, and it sits directly in the signup / login-2FA / password-reset request path.

**Impact:** a hung or slow Postmark/SMTP endpoint hangs the auth request until the platform's own outer timeout (or forever), holding a connection and a DB transaction context.

**Recommendation:** `axios.post(url, body, { headers, timeout: 10_000 })`; pass `connectionTimeout`/`socketTimeout` to `nodemailer.createTransport`. Optionally move mail off the request path entirely onto the existing BullMQ infrastructure (a `MAIL_QUEUE`) — auth flows only need "we accepted your request", not "the SMTP handshake completed".

### ~~M-5 · SSRF guard has a residual DNS-rebinding window~~ (fixed)

**Where:** `apps/backend/src/webhooks/ssrf-guard.ts` + `webhook-delivery.service.ts:31-55`

**Update:** fixed — `ssrf-guard.ts` now exports `resolvePinnedWebhookTarget()`, returning the specific validated IP alongside the existing checks; `webhook-delivery.service.ts` pins the outbound connection to that exact IP via an `undici` `Agent` with a `connect.lookup` hook, so `fetch()` never performs a second, independent DNS resolution. Live-verified against the dev stack (real delivery to a public URL succeeds through the pinned path; private/cloud-metadata URLs still rejected at save time). Added `undici` as an explicit dependency, pinned to v7 (v8 requires Node >=22.19; this stack runs Node 20).

**Observation:** `assertPublicWebhookUrl(url)` does its own `dns.lookup(hostname)` and validates the result; then `fetch(url)` does a **second, independent** DNS resolution to actually connect. The comment claims the send-time re-check closes the rebinding gap — it narrows it, but an attacker controlling the authoritative DNS for their domain can still answer "public IP" to the guard's lookup and "127.0.0.1 / 169.254.169.254" to `fetch`'s lookup milliseconds later.

**Impact:** a determined attacker with a webhook configured can still pivot the server into making a request to an internal address / the cloud metadata endpoint. Real, but requires DNS control and precise timing; the guard already blocks the easy cases well.

**Recommendation:** resolve once, validate the resolved IP, then connect to **that IP** with the original `Host` header preserved — either via an `undici` `Agent` with a `connect`/`lookup` hook that pins the validated address, or by building the request against `https://<ip>/...` + `headers: { Host: hostname }` (and `servername` for TLS SNI). This removes the second lookup entirely.

### ~~M-6 · Frontend mutations are fire-and-forget with no error handling~~ (fixed)

**Update:** fixed for the 10 fire-and-forget handlers that actually had this bug, across 7 files (`AdminFaqClient`, `AdminFeaturesClient`, `AdminBlogClient`, `AdminFraudClient`, `AdminUsersClient`, `AdminProvidersClient`, `AdminServicesClient`) — the other admin components' mutations already checked `res.ok` with their own error-state UI (create/edit forms, refund, verify-health, some deletes). New `apps/frontend/src/lib/mutate.ts` wraps `fetch`, throws on a non-ok response or network failure after surfacing the message via the existing `sonner` toast; every affected handler now wraps its call in `try/catch` and skips the refetch on failure instead of masking it as a no-op. Live-verified via Playwright (a forced server-side failure shows the toast and leaves the row unchanged; a normal toggle right after still works).

**Where:** every admin `*Client.tsx` — e.g. `AdminUsersClient.tsx` `toggleBan`, `adjustBalance`:

```ts
async function toggleBan(user: AdminUser) {
  await fetch(`/api/admin/users/${user.id}`, { method: 'PATCH', ... });
  fetchList(); // runs whether the PATCH succeeded or not
}
```

**Observation:** `res.ok` is never checked. A failed ban / balance adjustment / service edit shows no error; `fetchList()` then re-renders the *unchanged* data, so the admin sees "nothing happened" with no explanation. This pattern repeats across ~10 components.

**Impact:** on an admin surface that moves money (`adjustBalance`) and enforces policy (`toggleBan`), a silently-swallowed failure is a real operational hazard — the admin believes an action took effect when it didn't.

**Recommendation:** a shared mutation helper — `useMutation(fn, { onError })` or a plain `async function mutate(url, init)` that throws on `!res.ok` and surfaces the message via the existing `sonner` toast. Wire it into every mutating handler. (See also A-2 below — this falls out naturally from the `usePaginatedList` hook.)

### ~~M-7 · Backend `tsconfig` is not `strict`; `noImplicitAny: false`~~ (fixed)

**Where:** `apps/backend/tsconfig.json`

**Update:** fully fixed — `"strict": true`. Contrary to this finding's own estimate ("expect a few dozen annotations"), `noImplicitAny` alone produced zero `tsc` errors, and so did full `strict` on top of it — this codebase's existing typing discipline already covered it. The only fallout was `useUnknownInCatchVariables` (part of `strict`): 12 `catch (err) { ...${err}... }` log lines across 9 files needed the `err instanceof Error ? err.message : String(err)` idiom already used correctly elsewhere in the same codebase, plus one genuinely-unnecessary non-null assertion in `session.service.ts` the stricter checker caught. `tsc`/lint/full test suite/build all clean; live-verified.

**Observation:** only `strictNullChecks` is on. `noImplicitAny`, `strictFunctionTypes`, `strictBindCallApply`, `strictPropertyInitialization`, `noImplicitThis`, `alwaysStrict` are off (some explicitly). `noFallthroughCasesInSwitch: false` is explicitly disabled despite `legacy-api.controller.ts` being a large `switch`. This is the direct cause of the "~70+ `@typescript-eslint/no-unsafe-*` per spec file" baseline the test suite tolerates.

**Impact:** whole classes of bug (typos in property access, `any` propagation from untyped library returns, un-narrowed union access) are invisible to the compiler. The provider-adapter response parsing (H-2) is exactly this.

**Recommendation:** turn on `noFallthroughCasesInSwitch` now (cheap, catches real bugs). Then `noImplicitAny: true` as a tracked effort — expect a few dozen annotations, mostly in adapters and admin services; each one is a place the compiler currently can't help. `"strict": true` is the destination.

### ~~M-8 · The two Zustand polling stores are duplicated~~ (fixed)

**Where:** `apps/frontend/src/stores/rentalsStore.ts` and `walletStore.ts`

**Update:** fixed — new `createPollingStore({ endpoint, intervalMs, initialState, select })` in `stores/createPollingStore.ts` holds the shared hydrate/refresh + ref-counted-polling logic; both stores now just supply their own config. `subscriberCount`/`intervalHandle` live in the factory call's own closure (one pair per store), not file-scope globals, per this finding's own recommendation. Public API unchanged except `useRentalsStore`'s `hydrate()`, now `{ rentals }`-shaped like `useWalletStore`'s always was (4 call sites updated). Added `createPollingStore.spec.ts` — first coverage either store's polling logic ever had.

**Observation:** identical structure — `create<...>` with `hydrate`/`refresh` (fetch + `res.ok` check + `set` + swallow-and-keep-last), plus a module-level `let subscriberCount` / `let intervalHandle` ref-counting hook (`useRentalsPolling` / `useWalletPolling`). Only the URL, the poll interval, and the state shape differ.

**Impact:** two copies of the ref-counting logic (which is subtle — get it wrong and you leak intervals or stop polling early); `uiStore` is a third store with its own conventions.

**Recommendation:** a `createPollingStore<T>({ endpoint, intervalMs, select })` factory returning `{ useStore, usePolling }`. The module-level mutable `subscriberCount`/`intervalHandle` should move into a closure the factory owns, not file-scope globals.

---

## Low

### ~~L-1 · Stale comments / doc drift~~ (fixed)

**Update:** fixed — all four items corrected (the `webhooks.service.ts` one was already fixed earlier as part of M-2).

- `main.ts:37` and `proxy.ts:41` still say "NOWPayments IPN" — it's `MerchantGatewayGateway` now.
- `provider-router.service.ts` class docstring documents `getByAccountId()`; the method is `getByProviderName()`.
- `webhooks.service.ts` comment claims `ProviderAccount.apiKeyEncrypted` is "plaintext despite its name" — it's AES-256-GCM encrypted (see M-2).
- `rentals.service.ts:61` comment says providers are tried "in priority order" — `ProviderRouterService` has no priority, it's `createdAt desc`.

### ~~L-2 · `RentalsService.findHistoryForUser` hardcodes the status enum~~ (fixed)

**Update:** fixed — `ALL_STATUSES` is now `Object.values(RentalStatus)`.

`const ALL_STATUSES = ['WAITING','RECEIVED','CANCELLED','EXPIRED','FINISHED']` duplicates Prisma's `RentalStatus`. Use `Object.values(RentalStatus)`.

### ~~L-3 · `RentalsService.toDto` takes a hand-written structural type~~ (fixed)

**Update:** fixed — now `Prisma.RentalGetPayload<{ include: { service: true; smsCodes: true } }>`.

Lines 425–441 spell out the shape inline. Use `Prisma.RentalGetPayload<{ include: { service: true; smsCodes: true } }>` so the DTO input stays in sync with the query automatically.

### ~~L-4 · `RentalsService.create()` is one ~217-line method~~ (fixed)

**Update:** fixed — split into `resolveServiceAndUser()` → `reserveNumber()` (the failover loop) → `persistRentalTx()` (the Serializable block) → `enqueuePolling()`, exactly as suggested (the outer try/catch stays in `create()` since it needs `rented`/`usedAdapter` from the reservation stage to release the number on a later stage's failure). All 12 existing `create()` tests pass unmodified; live-verified against the dev stack.

The concurrency ordering is correct and the comments justify it, but it can still be read more easily as `#resolveService()` → `#reserveNumber()` (the failover loop) → `#persistRentalTx()` (the Serializable block) → `#enqueuePolling()`. Pure extraction, same order, same transaction boundaries.

### ~~L-5 · `findMineForDelivery` uses `findFirst` on a `@@unique` column~~ (fixed)

**Update:** fixed — now `findUnique({ where: { userId, isActive: true } })`, matching every other webhook lookup in this codebase.

`webhooks.service.ts` — everywhere else queries `webhook.findUnique({ where: { userId } })`; this one uses `findFirst({ where: { userId, isActive: true } })`. Harmless but inconsistent; `findUnique` + an `isActive` check (or a compound filter) is clearer about the 1:1 relationship.

### ~~L-6 · `EventsService` drops events when RabbitMQ is unavailable~~ (fixed)

**Update:** fixed — implemented the transactional outbox exactly as suggested. A new `OutboxEvent` table is written in the same DB transaction as the `SmsCode` row (both the LTR and non-LTR paths in `RentalPollingProcessor`, which no longer talks to `EventsService` directly at all). A new `OutboxDispatcherCron` (`@Interval(5_000)`) picks up unpublished rows oldest-first and calls `EventsService.publish()`, which now returns a boolean so the dispatcher can tell a real publish apart from a dropped one — it only stamps `publishedAt` on success, and stops the batch (retrying from the same row next tick) the moment the broker is confirmed still down. Live-verified against the real dev stack: inserted a row simulating one written during an outage, restarted the backend so the dispatcher started running, and watched it get published and `NotificationsEventsConsumer` create the downstream notification within one tick. 223/223 backend tests pass.

Graceful (logged, doesn't crash), but a dropped `sms.received` means that customer's webhook + push never fire for that code. If webhook delivery is a paid/SLA feature, consider a transactional outbox (write the event row in the same DB transaction as the SMS code, a worker publishes and marks it sent). Deferrable until webhooks matter commercially.

### ~~L-7 · No per-route-group frontend error boundaries~~ (fixed)

**Update:** fixed — `(admin)/error.tsx` and `(client)/error.tsx` added, styled to match each area's own light theme rather than the root boundary's dark public-site styling.

`app/error.tsx` and `app/not-found.tsx` exist; `(admin)/error.tsx` and `(client)/error.tsx` would let a crash in one area fall back without blanking the whole shell.

---

## Architecture-level recommendations

### ~~A-1 · Introduce a domain-error convention (backend-wide)~~ (fixed)

**Update:** fixed — new `common/errors/domain-exception.ts` exports `DomainException<TCode>` (per-module code enums, as the finding's parenthetical allowed), constructed with `{ statusCode, code, message }` instead of a bare string. `RentalError`/`RentalNotFoundError` (M-3) now build on it; new `wallet-error.ts` applies the same convention to `WalletService.transfer()`'s bare-string errors. `AllExceptionsFilter` needed no changes — it already renders any `HttpException` via `getResponse()` verbatim, so extending `HttpException` this way was enough on its own. Live-verified: real `NOT_ENOUGH_BALANCE`/`TRANSFERS_DISABLED` responses now carry `.code`; the legacy API's mapping is unaffected. Frontend consumption of `.code` intentionally not added — nothing currently branches on a specific code client-side, so there's nothing to wire up yet.

M-3 is one instance; the pattern recurs (`WalletService` throws `BadRequestException('TRANSFERS_DISABLED')`, `'CANNOT_TRANSFER_TO_SELF'`, `'NOT_ENOUGH_BALANCE'` as bare strings). Define `enum DomainError` (or per-module code enums) and a light `DomainException` that carries `{ code, httpStatus }`. Controllers, the legacy surface, and the frontend all key off `code`. `AllExceptionsFilter` already exists — extend it to render `{ code, message }` consistently. This is the backbone that makes M-3 and the frontend's error handling (M-6) clean instead of ad hoc.

### ~~A-2 · `usePaginatedList<T>(endpoint)` hook (frontend-wide)~~ (fixed)

**Update:** fixed for the 10 admin-area list components (`AdminFraudClient`, `AdminProvidersClient`, `AdminUsersClient`, `AdminServicesClient`, `AdminPaymentsClient`, `AdminFaqClient`, `AdminFeaturesClient`, `AdminBlogClient`, `AdminReferralsClient`, `AdminAuditLogClient`) — `apps/frontend/src/hooks/usePaginatedList.ts` plus the shared `Paginated<T>` envelope in `apps/frontend/src/lib/pagination.ts` (also covers A-3's need for this shape). `useCallback` + a single-dependency effect satisfies `exhaustive-deps` natively, so the suppression comment is gone rather than just centralised. The 4 dashboard components (`RentalsClient`, `ServicesClient`, `PaymentsClient`, `WalletClient`) use a materially different shape (nested `history` object, URL sync, extra filters, a first-run guard, polling) and are intentionally left for a separate follow-up — see git history for the full investigation. M-6's mutation helper is still open.

Every admin list component re-implements: the `Paginated<T>` interface, the `items/total/pageCount/page/limit/searchInput/search/loading` state cluster, a `fetchList()` with `URLSearchParams` + `setLoading` + `try/finally`, a `useEffect([page,limit,search])` with `// eslint-disable-next-line react-hooks/exhaustive-deps`, and `handleSearchSubmit`/`handleClearSearch`. One hook returns all of it (`{ items, total, pageCount, page, setPage, limit, setLimit, search, setSearchInput, submitSearch, clearSearch, loading, refetch }`) and centralises the `exhaustive-deps` suppression in one audited place. Pair it with the mutation helper from M-6. Removes ~50 lines from each of ~10 components and eliminates a class of copy-paste divergence (`AdminUsersClient` tracks `total`/`pageCount` in separate state; others don't — the hook makes it uniform).

### A-3 · Shared `Paginated<T>` type across the boundary (partially fixed)

**Update:** fixed on the frontend side, at the "at least" bar this finding itself named — every one of the ~15 per-component `PaginatedX` interfaces (the 10 from A-2's admin components plus `RentalsClient`/`ServicesClient`/`PaymentsClient`/`WalletClient`) is now `type PaginatedX = Paginated<T>` against `frontend/src/lib/pagination.ts`. The Rental/Transaction DTO half of this finding turned out to already be non-duplicated (both live in one place, `lib/dashboardFormat.ts`, imported everywhere). **Not done:** a `packages/shared` package unifying this with the backend's identical `PaginatedResult<T>` — that needs new workspace/Dockerfile/build-config infrastructure touching both apps' deployment, a bigger, separate decision.

Backend `PaginatedResult<T>` (in `list-query.dto.ts`) and the frontend's per-component `PaginatedUsers`/`PaginatedServices`/… are the same shape declared ~15 times. Put one `Paginated<T>` in a shared location (a `packages/shared` types package, or at least `frontend/src/lib/pagination.ts`) and import it. Same for the rental/transaction DTO shapes the frontend redeclares.

### ~~A-4 · Consider splitting `AdminModule`~~ (fixed)

**Update:** fixed — split into `AdminAuditModule` (the cross-cutting piece nearly every other admin service injects, so it's its own module the others import), `AdminCmsModule`, `AdminUsersModule`, `AdminProvidersModule` (providers + services/pricing together, not split further — `AdminProvidersService` already injects `AdminServicesService` directly), and `AdminBillingModule`, composed by `AdminModule` (which also keeps `AdminOverviewController`/`Service` directly — not worth a sixth module for one dependency-free pair). Pure reorganization, no controller/service code touched. Live-verified: all 14 routes map correctly, and the cross-module `AdminAuditService` dependency actually works (a real FAQ create/delete wrote audit entries readable back via `AdminAuditModule`'s own endpoint).

Not urgent — the 14 controllers/services are individually small and well-scoped — but `AdminModule` importing 28 providers in one flat list is where it starts to strain. `AdminCmsModule` (faq/features/pages/blog/settings), `AdminUsersModule`, `AdminProvidersModule`, `AdminBillingModule` (payments/referrals/fraud), `AdminModule` composing them, would give each area its own testable boundary. Do this only if the admin surface keeps growing.

---

## What's already strong (leave alone)

- **`main.ts` bootstrap** — CORS allowlist with production fail-loud, helmet, global filter, `ValidationPipe` config, `trust proxy`, shutdown hooks, opt-in Swagger, unhandled-rejection guard on `bootstrap()`.
- **`secret-cipher.ts`** — correct AEAD (AES-256-GCM), scrypt KDF, self-contained `iv.tag.ct` format, fail-loud key resolution mirroring the JWT secret. Don't touch.
- **`JwtStrategy.validate()`** — the `tokenVersion` + live ban/delete re-check on every request is exactly right and is what makes logout/ban actually revoke.
- **`RentalsService.create()` concurrency design** — provider call outside the transaction, Serializable insert with the limit check inside it, conditional `updateMany` for the LTR debit, number released back to the provider on any failure. This is the hard part and it's done correctly.
- **`WalletService.handleDepositWebhook`** (post-`d1850b0`) — invoice-amount crediting, idempotent conditional claim, mismatch handling.
- **`ssrf-guard.ts`** — covers literal IPs, DNS results, IPv4-mapped IPv6, CGNAT, cloud-metadata, internal Docker hostnames, and re-checks at send time. M-5 is a refinement, not a rewrite.
- **`proxy.ts`** — Origin/Referer CSRF check for `/api/**`, `X-Forwarded-*`-aware self-origin, three-tier route gating, sliding-session refresh that fails open on backend hiccups, admin API returns 401 (not a redirect).
- **`serverApi.ts`** — single funnel for backend calls, timeout, malformed-response handling, session cookie read in exactly one place.
- **`EventsService`** — the ready-promise to survive cross-module init ordering, degrade-don't-crash when RabbitMQ is down.
- **Test coverage** — 160 backend tests concentrated on money and auth; the Playwright E2E that already caught two real bugs.

---

## Suggested sequencing

1. **L-1** (stale comments) — 20 minutes, zero risk, do it first.
2. **M-7** `noFallthroughCasesInSwitch: true` + fix whatever it flags.
3. **A-1** domain-error convention → unblocks **M-3** and **M-6**.
4. **H-2** provider adapter base class + credential resolver → folds in **M-1** (add the real terminal-state mapping while you're in there) and the `getatext` error handling becomes the shared default.
5. **A-2 / A-3 / M-8** frontend consolidation (hook + shared types + polling-store factory) → then **M-6** mutation handling drops in.
6. **H-1** split `auth.service.ts` — largest effort, do it when the above have reduced the surrounding churn.
7. **H-3** route-handler collapse — independent, do any time.
8. **M-2** encrypt webhook secret (needs a migration).
9. **M-4** mail timeouts (quick), **M-5** SSRF pinning (needs an `undici` agent), **L-2–L-7** as touched.
