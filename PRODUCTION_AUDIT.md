# Production Readiness Audit — DiceSMS/odoSMS

**Date:** 2026-09-06
**Scope:** apps/backend (NestJS + Prisma + PostgreSQL), apps/frontend (Next.js 16 App Router), docker-compose (dev + prod)
**Method:** Read-only code inspection + live `prisma migrate status` + `npm audit` on both apps. No files were modified to produce this report.

**Overall verdict:** this is a mature, actively-hardened codebase, not a prototype. Auth/authorization, CSRF, money-transfer atomicity, CORS, secret handling, and dependency health are all in genuinely good shape — see "What's already solid" at the end. The findings below are real gaps found through code inspection, not generic checklist filler. Severity: 🔴 CRITICAL / 🟠 HIGH / 🟡 MEDIUM / 🟢 LOW (🟢 items are confirmations, not action items, unless noted).

---

## 1. Architecture

**Current:** NestJS backend with Controller → Service → Prisma layering (clean, no god controllers); Next.js 16 App Router frontend with a real server-side API proxy layer (`serverApi.ts`) and Zustand stores for client polling. Docker Compose for both dev and — already — production.

**Problems:**
- 🟡 `auth.service.ts` (881 lines, 30+ methods) owns signup/login/OAuth/2FA/verification/reset/referrals/API keys/avatar/deletion. Delegates correctly to other services, so it's cohesion drift, not a layering violation — but it's the one file that will keep growing.
- 🟠 No CI/CD pipeline exists at all (§6, DevOps) — the single largest gap between "can deploy" and "should deploy."

**Recommended:** split `AuthService` into `AuthService` / `TwoFactorService` / `AccountService` when convenient (not urgent). Add a CI pipeline before the next deploy that touches money-handling code.

**Critical architectural risks:** none structural. The two money-race conditions in §2 are the closest thing to an architectural risk — they stem from webhook/cron handlers not following the conditional-WHERE debit pattern used everywhere else in the codebase.

---

## 2. Backend

### Code quality
- 🟢 Clean layering, DI used correctly throughout, no magic-value proliferation found.
- 🟡 `common/dto/list-query.dto.ts` — `limit` has `@Min(1)` but no `@Max`; `?limit=1000000` forces a million-row `take` on any paginated endpoint (rentals, wallet, notifications, all admin lists).

### Security
- 🟢 **No IDOR found** — every by-ID service call scopes by `userId` (`rentals.service.ts:270,278,309,326`, `notifications.service.ts:31`, `webhooks.service.ts:34-95`, wallet, search).
- 🟢 **No unguarded sensitive endpoint** — every `admin/*` controller carries `@AdminOnly()`/`@StaffOrAdmin()`; handler-level `@Roles('admin')` correctly overrides class-level guards where needed.
- 🟢 No hardcoded secrets anywhere in `src/`; `JWT_SECRET` fails hard at boot in production if left at the dev default.
- 🟢 CORS: allowlist-only, throws at boot if unset in production; `helmet()` applied.
- 🟠 `admin-settings.service.ts:69` `revokeAdmin()` sets `role: 'user'` but never bumps `tokenVersion` — since `role` is baked into the JWT at issue time and `JwtStrategy` only re-checks `tokenVersion`/ban/deletion (not role), **a revoked admin keeps full admin API access for up to 7 days** (the token's lifetime).
- 🟠 `rentals.service.ts:92` — `NO_NUMBERS_AVAILABLE` error message concatenates raw upstream provider failure strings and returns them to the end user; provider adapters build URLs containing API keys, so a provider error embedding its request URL could leak a provider credential to any logged-in user.
- 🟡 `auth.service.ts:499` avatar upload validates `file.mimetype.startsWith('image/')` — `mimetype` is client-supplied, not sniffed from bytes. An SVG with embedded JS labeled `image/svg+xml` would pass; Cloudinary's `resource_type: 'image'` contains most of the blast radius but a magic-byte check + explicit allowlist (`png`/`jpeg`/`webp`) would close it properly.
- 🟡 `auth.service.ts:857-866` grants `admin` role via an `ADMIN_EMAILS` env list at login — **UNKNOWN/NEEDS VERIFICATION**: confirm this list is unset or tightly held in the actual production environment.
- 🟡 Swagger UI mounted at `/docs` with no environment gate — exposes the full API surface (every route/DTO shape, including admin) to unauthenticated users in production.
- 🟡 `jwt-secret.ts` only checks for exact equality with the known default; an empty or 4-character `JWT_SECRET` would pass. Add a minimum-length assertion.
- 🟡 `qs` (transitive, via `@nestjs/platform-express`) — 1 moderate advisory (DoS via crafted query string); `npm audit fix` resolves it.

### Performance
- No N+1 patterns found in the sampled services; pagination helper (`paginate()`) used consistently for list endpoints.
- 🟠 No `app.set('trust proxy', ...)` in `main.ts`. Behind a reverse proxy, the throttler's IP tracker sees the proxy's IP, so **all users share one rate-limit bucket** — both weakens brute-force protection and can lock out legitimate traffic under load. The codebase already threads a manual `X-Client-IP` header for fraud checks elsewhere, but the throttler doesn't use it.
- 🟠 `ThrottlerGuard` uses default **in-memory storage** (no `@nestjs/throttler-storage-redis`, despite ioredis already being a dependency for BullMQ) — with N replicas, effective limits multiply by N and reset on every deploy.

### Error handling
- 🟠 **No global exception filter exists** (`src/common/filters/` is empty). Nest's built-in fallback returns a generic 500 with no stack leak, but every unhandled `PrismaClientKnownRequestError` becomes an opaque 500 with no correlation ID and no consistent envelope.
- 🟡 `findUniqueOrThrow` call sites (`rentals.service.ts:45`, `wallet.service.ts:41,223,248`) throw Prisma's `P2025` unmapped, surfacing as a bare 500 instead of a 404.

### Validation
- 🟢 Global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`; DTOs sampled across wallet/rentals/admin are all correctly decorated (e.g. `TransferDto` blocks negative amounts).
- 🟠 `legacy-api.controller.ts:31` (the sms-activate-compatible surface) takes `@Query() query: Record<string,string>` with **no DTO at all** — an authenticated, money-spending surface with zero shape/type/length enforcement (Prisma still parameterizes, so not directly injectable, but nothing stops malformed/oversized input reaching `rentalsService.create()`).
- 🟡 `search.controller.ts:16` — `q` param has no `@MaxLength`; feeds two unbounded `contains` queries, i.e. a cheap sequential-scan DoS vector.

### Authentication / Authorization
- 🟢 Per-request revocation is real: `jwt.strategy.ts:31-42` re-checks `tokenVersion`, `isBanned`, `deletedAt` on every guarded request — not just at token issue.
- 🟢 API keys are SHA-256 hashed and ban-checked.
- (See "revokeAdmin" finding above — the one gap in an otherwise solid authz story.)

### Database access
- 🟢 Money-moving operations use the correct **conditional-WHERE debit** pattern (balance check baked into the `UPDATE`'s `WHERE`, not check-then-write) — verified in `wallet.service.ts:236-272` (transfer), `rentals.service.ts:114-174` (rental charge, `Serializable` isolation with compensating cancel), `rental-polling.processor.ts:126-137`, `ltr-billing.cron.ts:48-52`. This is the right approach and it's applied consistently — **except** the two spots below.
- 🟠 `wallet.service.ts:181-219` — deposit-webhook idempotency check (read `status !== 'FINISHED'`) and the balance credit happen in **separate transactions** with no unique constraint or conditional WHERE tying them together. Two concurrent IPN retries (payment gateways retry aggressively, and this endpoint has no rate limit) can both pass the check and **double-credit the same deposit**. Fix: fold the status flip into the same `updateMany({ where: { id, status: { not: 'FINISHED' } } })` guard already used everywhere else, and bail if `count === 0`.
- 🟠 `ltr-billing.cron.ts:36-41` — selects due LTR rentals with no lease/lock and no overlap guard. Two replicas both running the hourly cron will each process the same due set and **double-charge every LTR renewal** — the per-charge conditional debit prevents overdraft but not duplicate charges, since each debit is independently valid. Needs a distributed lock or a `lastBilledAt`-based claim in the WHERE clause.
- 🟡 `wallet.service.ts:167-173` `createDeposit` calls the external gateway, *then* persists the `PendingDeposit` row with no transaction — a crash in between orphans a real, payable gateway invoice with no local record, silently losing the user's money when the IPN arrives and finds nothing to match.
- 🟡 `wallet.service.ts:231` `transfer()` resolves the recipient by email and only checks existence — never checks `deletedAt`/`isBanned`. A transfer can land in a deleted/banned account, where it's unreachable to both parties. (Cross-referenced from the database audit below.)

### Logging
- 🟢 Nest `Logger` used consistently; **zero `console.log`/`console.error`** in `src/`; no logger call site prints passwords/hashes/JWTs/API keys; admin user queries explicitly `select` away `passwordHash`/`apiKeyHash`.
- 🟠 `mail.service.ts:29` — the dev-mode fallback (used when `GMAIL_USER`/`GMAIL_APP_PASSWORD` are unset) logs the **complete email body at `warn` level**, including 2FA login codes, email-verification codes, and password-reset tokens — with **no `NODE_ENV` guard**. If mail credentials are ever missing or rotated out in production, every auth secret in flight lands in plaintext logs while the user-facing flow silently "succeeds" without actually sending anything.
- 🟡 A few call sites log user email addresses (low risk, worth a PII-retention note).
- 🟡 No structured/JSON logging, no request/correlation IDs.

---

## 3. Frontend

### Component architecture
- 🟢 Established shared design system (StatCard, Modal, TablePagination, SearchInput, DashboardPageHeader, TabBar) applied consistently across the client dashboard area (this session's work).
- 🟢 Zustand polling stores (`rentalsStore`, `walletStore`) use a correct refcounted subscribe pattern — verified across all 8 call sites, no duplicate-interval risk, no leak.
- 🟡 `CarrierStatus.tsx` and `dashboard/NotificationsBell.tsx` each run their own standalone `setInterval` outside the shared store pattern — not duplicating today, but inconsistent with the established convention.

### UX problems
- 🔴 **`src/components/Modal.tsx` — the single shared modal used everywhere has no `role="dialog"`, no `aria-modal`, no `aria-labelledby`, no Escape-key handler, no focus trap, and no backdrop-click-to-close.** Confirmed via grep: `aria-modal`/`role="dialog"` appear zero times in the whole component tree. Keyboard/screen-reader users can tab out of any modal into the inert page behind it, and cannot dismiss it without a mouse click on the ✕ (which itself has no `aria-label`). This is centralized — one fix in `Modal.tsx` propagates everywhere.
- 🟡 `RentalDetailModal.tsx:81` — the auto-renew toggle silently rolls back on failure with no error message; the user can't tell a real failure from a mis-click.

### API integration
- 🟠 ~10 Server Components (`dashboard/page.tsx`, `rentals/page.tsx`, `news/page.tsx`, several public marketing pages, `layout.tsx`) each **redeclare** `CORE_API_URL` locally and call bare `fetch()` instead of the existing `serverApi.ts` helper — meaning **these fetches have no timeout**. A hung backend stalls SSR indefinitely with no fallback (see next finding). `serverApi.ts` exports `CORE_API_URL`/`backendFetch` specifically to prevent this.
- 🟢 All client-component (`'use client'`) fetches correctly go through this app's own `/api/*` routes — the raw JWT never reaches browser JS. One documented, intentional exception (`ApiTryItOut.tsx`, a public API playground) calls the backend directly by design.

### Loading states / Error states
- 🟠 **No `loading.tsx` exists anywhere under `src/app`.** Every client-area page is a Server Component blocking on a `cache: 'no-store'` fetch; navigating between pages freezes the old page with zero feedback until the fetch resolves — compounds with the missing-timeout finding above (a hung backend = a frozen app with no visible loading state).
- 🟢 Where fetches do run client-side, loading/empty states are handled well and consistently (`LoadingOverlay` + specific empty-state copy across Wallet/Rentals/Services/Referrals).
- 🟢 Most user-triggered actions (login, deposit, avatar upload, forgot-password, suggest-service) show a clear error message on both non-2xx and network failure.

### Form validation
- Not separately audited beyond what's covered under Backend §Validation — frontend forms generally mirror backend constraints but backend is (correctly) the enforcement boundary.

### Responsive issues
- 🟢 Every table-heavy page (Rentals, Wallet, Payments, Referrals, all 11 admin list pages) wraps its table in a horizontal-scroll container. No page found that would overflow the viewport.

### Accessibility
- See Modal finding above (🔴) — this is the dominant accessibility issue.
- 🟡 Icon-only buttons are inconsistently labeled — some have `aria-label` (`NotificationsBell`, `TablePagination`'s current-page indicator), most icon buttons elsewhere don't.

### Performance
- 🟡 `next/image` is used **nowhere** in the codebase — every image (blog covers, avatars) is a raw `<img>` tag with no `next.config.ts` `images` block. Costs LCP/layout-shift specifically on the public marketing pages where it matters for SEO.
- 🟡 The admin rich-text editor (`RichTextEditor.tsx`, full TipTap + ProseMirror stack) is statically imported into `AdminBlogClient`/`AdminPagesClient` rather than via `next/dynamic` — loads on first paint of those admin pages even though the editor only appears inside a modal. Admin-only, limited blast radius.
- 🟡 `rentalsStore` polls every 3s with no `document.visibilitychange` pause — a backgrounded tab keeps polling indefinitely.
- 🟢 `npm audit --omit=dev`: 0 vulnerabilities across 468 production dependencies.

---

## 4. Database

Full detail already reviewed live against `schema.prisma` and `prisma migrate status` (24 migrations, **no drift, schema up to date**).

### Schema quality / Normalization
- 🟢 Effectively 3NF already. No repeating groups, no comma-separated columns; every `Json?` field is genuinely open-ended metadata, not a normalization shortcut.
- 🟠 `User.referredById` and the `Referral` table both encode the same referrer→referred fact, and they can legitimately disagree (signup skips creating a `Referral` row on a likely-self-referral, but still sets `referredById`) — different screens reading different sources will show different referral counts.
- 🟡 `Referral.totalEarnedCents` is a denormalized cache of the transaction ledger with no reconciliation job — silent drift is possible and currently unverifiable.

### Relationships / Foreign keys
- 🟡 **No `onDelete` clause is declared anywhere in the schema** (`grep -c onDelete` = 0). The implicit Prisma default (`Restrict` on required relations) happens to be the safe behavior here — financial tables can't be cascade-deleted by accident today — but this safety is *implicit*, not documented, and a single added `onDelete: Cascade` in the future would silently destroy ledger rows with no schema-level warning. Recommend making `Restrict` explicit on `Rental.user`/`Transaction.user`/`Referral.*`, `Cascade` explicit on genuinely disposable children (tokens, codes, push devices).
- 🟠 `AdminAuditLog.adminId` is a bare `String` with **no `@relation` to `User`** — nothing enforces that an audit row references a real admin, and no join is possible without a manual second query, which undermines the one table whose integrity matters most for accountability.

### Many-to-many
- 🟢 The one real m-n (`Service` ↔ `ProviderAccount`) is correctly modeled as an explicit join table (`ProviderServiceMap`) carrying extra fields — exactly right, nothing mis-modeled.

### Indexes
- 🟠 `TwoFactorCode.userId` and `EmailVerificationToken.userId` have no index, despite being queried on every 2FA login / verification attempt — the highest-churn unindexed foreign keys in the schema.
- 🟡 `Referral.referrerId` (the many-side, actually filtered by the referral dashboard and admin listing) has no index — only `referredId` does, via its `@unique`.
- 🟡 `AdminAuditLog.createdAt` has no index despite being paginated with `orderBy: { createdAt: 'desc' }` over an append-only table.

### Constraints / Data integrity
- 🟡 `Service.category` is a bare `String` driving the pricing-page filter tabs — a typo creates a phantom tab with no constraint to catch it. Same weaker case for `FaqItem.category`.
- 🟢 Enums are used correctly everywhere a bounded state machine exists (`RentalStatus`, `TransactionType`, `DepositStatus`, `FraudFlagStatus`, `ProviderHealthStatus`, etc.) — `ProviderHealthStatus` was recently migrated *from* a bare string, showing active tightening already happened once.
- 🟢 **Money handling is fully clean**: every monetary field is `Int` cents, zero `Float`/`Decimal` anywhere, no type drift across the ~10 money fields in the schema.

### Duplicate data / Data integrity problems
- 🟠 `wallet.service.ts:231` `transfer()` never checks the recipient's `deletedAt`/`isBanned` before crediting — funds can land in a deleted or banned account and become unreachable to both sender and recipient. (Same finding as Backend §Database access — listed once, applies to both lenses.)
- 🟡 Soft-delete (`User.deletedAt`) is otherwise enforced correctly everywhere it needs to be (login gate, JWT strategy, fraud cron) — this transfer path is the one gap.

---

## 5. API

### Endpoint consistency / Response structure
- 🟡 No consistent response envelope. Paginated list endpoints correctly share `{ items, total, page, limit, pageCount }` via a `paginate()` helper, but alongside that: bare arrays, bare `{ success: true }`, bare `{ message }`, bare domain objects, and (intentionally, for sms-activate compatibility) plain text on the legacy surface. Clients must special-case each endpoint shape.
- 🟡 Error semantics are similarly mixed — some throw machine-readable string codes (`'NOT_ENOUGH_BALANCE'`), others human prose (`'Rental not found'`).

### HTTP methods / status codes
- 🟢 Correctly varied (200/201/401/403 observed appropriately in samples); no evidence of "always return 200."
- 🟡 A few `findUniqueOrThrow` call sites surface Prisma's not-found as a bare 500 instead of 404 (see Backend §Error handling).

### Request validation
- See Backend §Validation — global `ValidationPipe` is solid; the one real gap is the DTO-less legacy API surface.

### Pagination / Filtering / Sorting
- 🟢 Shared, real pagination helper used consistently across list endpoints.
- 🟡 No upper bound on `limit` (see above).

### Authentication / Authorization
- Covered fully under Backend §2 — this is the strongest area of the whole audit.

### Rate limiting
- 🟢 Global + per-endpoint throttling exists and is well-tuned (signup 5/min, login 10/min, 2FA resend 3/min, etc.).
- 🟠 Effectiveness undermined behind a reverse proxy / multiple replicas (no `trust proxy`, in-memory storage) — see Backend §Performance.

### API versioning
- **UNKNOWN / NEEDS VERIFICATION** — no versioning scheme (`/v1/`, header-based, etc.) was observed; not necessarily a defect for a single first-party frontend + one legacy-compat surface, but worth a deliberate decision before opening the API more broadly.

---

## 6. DevOps

### Docker
- 🟢 **Correction to a common assumption**: real production Dockerfiles already exist (`apps/frontend/Dockerfile`, `apps/backend/Dockerfile`, `apps/mobile-bff/Dockerfile`), separate from the `.dev` variants, multi-stage (builder → runner), wired to `docker-compose.prod.yml`. The frontend correctly passes `NEXT_PUBLIC_API_URL` as a **build ARG** (the standard Next-in-Docker footgun, already handled). This is genuinely production-shaped work, not a gap.
- 🟡 Both production Dockerfiles run as **root** — no `USER node`/non-root UID.
- 🟡 Neither production Dockerfile nor `docker-compose.prod.yml` defines a `HEALTHCHECK` for backend/frontend (the infra services — Postgres/Redis/RabbitMQ — do have them); `/api/health` exists but isn't wired to the orchestrator, so a wedged app container won't be auto-restarted.
- 🟡 `apps/backend/Dockerfile` runs `prisma db seed` on every container boot — plausible if genuinely upsert-safe, but fragile if the deployment ever runs multiple backend replicas concurrently (**UNKNOWN** whether that's planned).

### Environment variables
- 🟢 No `.env` file is tracked in git (`git ls-files` confirms only `.env.example`); `.gitignore` correctly excludes real env files.
- 🟢 `docker-compose.prod.yml` sources every meaningful secret from `${VAR}` with **no fallback** — fails loudly rather than silently defaulting.
- 🟡 The **dev** `docker-compose.yml` hardcodes `JWT_SECRET: dev-secret-change-me` and other dev defaults — fine for local dev, but there's no guard stopping `docker compose up` (the default file) from being run on a server by mistake, which would boot with a publicly-known JWT signing key.

### Production configuration
- 🟡 Swagger `/docs` has no environment gate (see Backend §Security).
- 🟢 `JWT_SECRET` fails hard at boot on the known dev default in production (`NODE_ENV === 'production'` check).

### Build process
- No test suite exists in either app (`apps/frontend/package.json` scripts are only `dev`/`build`/`start`/`lint`) — see CI/CD below.

### Deployment / CI/CD
- 🔴 **No CI/CD pipeline exists at all** — no `.github/workflows/`, no `.gitlab-ci.yml`, no equivalent anywhere in the repo. Nothing runs lint, typecheck, or a build before code reaches a deployable Docker image. Combined with the fact production Dockerfiles already exist, this is the single largest gap between "can be deployed" and "should be deployed safely."

### Backups
- **UNKNOWN / NEEDS VERIFICATION** — no backup automation, retention policy, or restore-test evidence was found in the repo (this is typically infra/hosting-provider configuration, not application code, so its absence here isn't necessarily a defect — it needs to be verified against wherever the app is actually hosted).

### Monitoring
- **UNKNOWN / NEEDS VERIFICATION** — no APM/error-tracking SDK (Sentry, etc.) found wired into either app.

### Logging
- Covered under Backend §Logging — Nest's default logger only, no aggregation/correlation IDs, and the one real leak risk (mail fallback logging auth secrets) is listed there.

### Security headers (cross-cutting, called out here for DevOps visibility)
- 🟠 `next.config.ts` has no `headers()` block — zero of CSP / `X-Content-Type-Options` / `Referrer-Policy` / `Strict-Transport-Security` / `X-Frame-Options` are configured anywhere in the frontend. Because auth uses a `SameSite=Lax` httpOnly cookie (which **is** sent on framed top-level GET navigations), the missing `frame-ancestors`/`X-Frame-Options` makes the authenticated dashboard clickjackable. **UNKNOWN/NEEDS VERIFICATION**: whether a reverse proxy in front of the app (Coolify/Traefik — referenced in `proxy.ts`'s own comments) already injects these headers upstream; if so this severity drops.
- 🟢 Real compensating control already in place: `proxy.ts` enforces Origin/Referer CSRF validation on every non-safe `/api/**` request, with correct `X-Forwarded-*` handling and a fail-closed default.

---

## What's already solid (do not "fix" these)

- Authorization/IDOR: no unguarded endpoint, no cross-user data access found anywhere in the API.
- Money-transfer atomicity: the conditional-WHERE debit pattern is used correctly almost everywhere (two exceptions listed above).
- CORS + CSRF: allowlist CORS with boot-time fail-fast, plus real Origin/Referer CSRF checking on every API route.
- Secrets: nothing hardcoded, nothing committed to git, production fail-fast on the dev JWT default.
- Dependencies: 0 vulnerabilities in the frontend, 1 moderate (easily fixed) in the backend.
- Database: 3NF, clean money-as-cents typing throughout, migration history with no drift.
- Docker: real multi-stage production builds already exist for both apps.
- Polling/state management: the Zustand store refcounting is correct, no leaks or duplicate intervals.

---

## Priority-ordered action list

**🔴/🟠 — fix before or shortly after the next real-money deploy:**
1. Deposit-webhook double-credit race (`wallet.service.ts`) — real money.
2. LTR billing cron double-charge under multiple replicas (`ltr-billing.cron.ts`) — real money.
3. `Modal.tsx` accessibility (focus trap / Escape / dialog semantics) — one centralized fix, affects every modal in the app.
4. No CI/CD — add a pipeline that at minimum runs lint + typecheck + build on every push before this list gets much longer.
5. Frontend security headers (CSP, X-Frame-Options, HSTS) — verify first whether a reverse proxy already sets these; if not, add them.
6. Revoked admin keeps access for up to 7 days — bump `tokenVersion` in `revokeAdmin()`.
7. Rate limiting ineffective behind a proxy/multiple replicas — add `trust proxy` + Redis-backed throttler storage.
8. Mail-fallback logs 2FA codes/reset tokens in plaintext when mail credentials are missing — add a `NODE_ENV` guard.
9. Provider error strings (possible API-key leakage) surfaced to end users on rental failure.
10. Add a global exception filter.
11. `legacy-api.controller.ts` — add a DTO to the currently-unvalidated query surface.
12. Wallet `transfer()` should reject deleted/banned recipients.
13. `AdminAuditLog.adminId` should be a real `@relation`.
14. Missing indexes on `TwoFactorCode.userId` / `EmailVerificationToken.userId`.
15. ~10 Server Components should use `serverApi.ts`'s `backendFetch` (timeout) instead of bare untimed `fetch()`; add `loading.tsx` fallbacks.

**🟡 — quick wins, low risk, do opportunistically:**
- `@Max` on `ListQueryDto.limit`.
- Gate Swagger `/docs` behind an env check.
- Magic-byte + allowlist validation on avatar upload (currently trusts client `Content-Type`).
- Minimum-length assertion on `JWT_SECRET`.
- `npm audit fix` for the `qs` moderate advisory.
- Confirm `ADMIN_EMAILS` is unset/tightly held in the real production environment.
- Explicit `onDelete` on every relation (locks in currently-implicit safe behavior).
- Resolve the `User.referredById` vs `Referral`-table dual source of truth.
- Non-root user + `HEALTHCHECK` in both production Dockerfiles.
- `next/image` for blog/avatar images.

**UNKNOWN / NEEDS VERIFICATION (can't be determined from code alone):**
- Whether `ADMIN_EMAILS` is actually set/unset in the real production environment.
- Whether a reverse proxy in front of production already injects security headers (would change §DevOps severity).
- Backup automation, retention, and restore-testing — likely hosting-provider configuration, not in this repo.
- Whether multiple backend replicas are planned (affects the seed-on-boot and LTR-cron findings' urgency).
- API versioning strategy, if the API is ever opened beyond the first-party frontend + legacy-compat surface.
