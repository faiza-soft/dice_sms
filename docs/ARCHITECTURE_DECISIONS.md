# odoSMS — Architecture Decision Records (ADR)

Short, dated records of decisions that shaped this repo's structure — written so a new engineer (or future us) can see *why*, not just *what*.

---

## ADR-001 — Backend wholesale SMS provider: SMS-Man primary, 5sim secondary, GrizzlySMS niche fallback

**Date:** 2026-08-19
**Status:** Accepted

**Context:** The original plan assumed SMS-Activate.org as the primary backend supplier. Research showed SMS-Activate itself shut down in December 2025, and its marketed "successor" Hero-SMS carries credible exit-scam allegations (35/100 trust score, blacklisted by security vendors, migrated users' balances never honored).

**Decision:** Source numbers from **SMS-Man** (primary — best independent reliability rating, largest catalog), **5sim.net** (secondary/failover — cheapest, decent API), and **GrizzlySMS** (niche fallback — only for Telegram/Discord-class services where it tests well). **Hero-SMS is explicitly excluded.**

**Consequence:** The `ProviderAdapter` interface (see `apps/backend/src/provider`) must never be written as if one provider is permanent — a second, tested, production-ready adapter is mandatory before launch, not a "someday" item. See ADR-003 for the resulting architecture rule.

---

## ADR-002 — Single frontend app, role-based access — not three separate deployable apps

**Date:** 2026-08-24
**Status:** Accepted (supersedes an earlier draft of this repo that split `client-dashboard`, `admin-dashboard`, and `website` into three separate Next.js apps)

**Context:** An earlier pass at this repo scaffolded three independent Next.js apps — one for the client dashboard, one for the admin dashboard, one for the public website — reasoning that separating the admin bundle from public-facing code is good security hygiene, and that each area could deploy/scale independently. The team decided against this: **there will be one dashboard, one frontend project.** Branches are still organized per area of work (client dashboard / admin dashboard / website), but they all land in the same app.

**Decision:** `apps/frontend` is the **only** Next.js app. It is split internally by **Next.js route groups**, not by separate deployables:

```
apps/frontend/src/app/
├── (public)/    → /, /pricing, /login, /signup           — no auth required
├── (client)/    → /dashboard, /wallet, /history,          — any logged-in user
│                  /referrals, /profile
└── (admin)/     → /admin, /admin/services, /admin/users   — role === 'admin' only
```

Access control is enforced in one place, `apps/frontend/src/proxy.ts`, which:
1. Reads the `odosms_token` httpOnly cookie set by the backend on login.
2. Verifies it with `jose` (edge-compatible JWT verification) against the same `JWT_SECRET` the NestJS backend signs with.
3. Redirects to `/login` if there's no valid session on a `(client)` or `(admin)` route.
4. Redirects non-admins away from `/admin/*` back to `/dashboard`.

Route-group folders `(public)`, `(client)`, `(admin)` do **not** appear in the URL and enforce nothing by themselves — they exist purely to give each area its own `layout.tsx` and to keep the branch-to-folder mapping in `docs/GIT_WORKFLOW.md` exact. The actual security boundary is the middleware, not the folder name.

**Why this over three apps:**
- One Next.js build, one deploy, one Docker service (`frontend`, port 3001) instead of three — meaningfully less operational overhead for a small team on a 2-week MVP timeline.
- Shared UI primitives (buttons, tables, the design system) live in one place with no cross-app package to version and publish.
- The team explicitly chose "one dashboard" as a product decision, not just a technical shortcut.

**Trade-off accepted:** admin code technically ships in the same JS build as the public site (though route-based code-splitting keeps admin-only chunks out of the public bundle at request time, since Next.js only loads the JS for the route actually visited). If a hard security boundary between admin and everything else becomes a real requirement later (e.g. a compliance audit demands it), revisit this ADR and split `(admin)` back out into `apps/admin` — the route-group structure makes that split mechanical rather than a rewrite, since the pages/layouts already live in an isolated subtree.

**Branch mapping stays area-based, not app-based** (see `docs/GIT_WORKFLOW.md` §2): `client-dashboard/<name>`, `admin-dashboard/<name>`, and `website/<name>` branches all target `apps/frontend`, just different route-group subtrees, so parallel work stays low-conflict without needing separate repos or apps.

---

## ADR-003 — Provider abstraction is a hard architectural requirement, not an optimization

**Date:** 2026-08-19
**Status:** Accepted

**Context:** Directly downstream of ADR-001 — this market has now seen two major backend providers (SMS-Activate, and the platform DaisySMS built on top of it) disappear within months of each other.

**Decision:** `apps/backend/src/provider` defines a single `ProviderAdapter` interface (`getNumber`, `getStatus`, `cancel`, `getPrices`) implemented separately per supplier (`SmsManAdapter`, `FiveSimAdapter`, `GrizzlySmsAdapter`). A `ProviderRouterService` selects and fails over between them at runtime. This ships in the initial backend build (see `PROJECT_PLAN.md` Phase 1/2), not as a later hardening pass — a single-provider MVP that only gets abstraction "later" is treated as a launch-blocking gap, because the entire premise of entering this market is that the previous incumbents didn't have it.

**Consequence:** Every new provider integration is a new adapter class behind the existing interface — never a special case threaded through the rental/wallet business logic.

---

## ADR-004 — Provider capability flags (`supportsLongTerm`) instead of per-provider special-casing

**Date:** 2026-09-22
**Status:** Accepted

**Context:** The Durian RCS adapter (`apps/backend/src/provider/adapters/durianrcs.adapter.ts`) sources numbers that Durian's own API releases automatically 5 minutes after issuance — it can fulfill a one-time rental but can never stay assigned to one customer across days the way a long-term rental (`Rental.isLtr`) needs. Before this change, nothing in `ProviderAdapter` or `RentalsService.reserveNumber()` distinguished "this provider can do LTR" from "this provider can rent a number at all" — an LTR request could route to Durian RCS and silently fail to actually hold the number for the billing period.

**Decision:** `ProviderAdapter` (`apps/backend/src/provider/interfaces/provider-adapter.interface.ts`) gained an optional `supportsLongTerm?: boolean` capability flag, defaulting to `true` when unset so every adapter written before this flag existed (Tell A Bot, Getatext, SMS-Man, mock) keeps behaving exactly as before. `RentalsService.reserveNumber()` now skips a candidate provider when `dto.isLtr && candidate.adapter.supportsLongTerm === false`. `DurianRcsAdapter` sets `supportsLongTerm = false`. Its `getCountryList()` was also narrowed to US only (`cuy === 'us'`), rather than the 100+ countries Durian's real `getCountryPhoneNum` response reports — the catalog imported from Durian's dashboard was priced per service with no per-country breakdown, so exposing other countries would let a customer pick one the imported price was never actually quoted for. Separately, the adapter's base API path, its SMS waiting-vs-terminal status code handling, and its `getMobile`/`getCountryList` request parameters were corrected to match Durian's real v2.0 API (previously had bugs causing failed/incorrect calls).

**Consequence:** An optional capability flag on `ProviderAdapter`, defaulting to the pre-existing behavior and checked by the router/service layer, is the template for any future provider-specific constraint — consistent with ADR-003's rule that a new provider is a new adapter behind the existing interface, never a special case threaded through business logic.

## ADR-005 — Extend the existing transactional outbox for rental-polling durability, LTR SMS idempotency, resilient admin audit logging, and secure-by-default route protection

**Date:** 2026-09-23
**Status:** Accepted

**Context:** A full-codebase line-by-line review (2026-09-22/23) found four related correctness/security gaps, all sharing the same root shape — a durable DB write followed by a separate, unguarded side effect that could fail independently:
1. `RentalsService.create()` committed the Rental row (and, for LTR, debited the user's balance) in `persistRentalTx()`, then called `enqueuePolling()` — a bare BullMQ `.add()` — afterward, outside any transaction. If Redis was down/slow at that moment, the rental was left `WAITING` forever with no job ever polling it, and an LTR charge was never refunded.
2. `RentalPollingProcessor`'s LTR "received code" branch wrote a `SmsCode` row on every poll cycle with no idempotency guard (unlike the non-LTR branch's `status: WAITING → RECEIVED` claim) — a provider that re-reports an already-delivered code produced duplicate rows.
3. `AdminAuditService.log()` was awaited, unguarded, after 29 different admin mutations across 12 services had already committed — a transient failure writing the audit row turned an already-successful action (most seriously, `AdminPaymentsService.refundRental`) into an apparent 500, tempting a confusing/risky retry.
4. `apps/frontend/src/proxy.ts` protected page routes via an allow-list (`isClientRoute`) that a new page had to be manually added to — `/esim` was never added, so it (and `config.matcher`, a second independent allow-list) let it through with zero session enforcement. `RoleGuard.tsx`'s client-side fallback compounded this: an unconfirmed `/api/me` result was treated as "normal client," not "unauthenticated."

**Decision:**
- **Rental polling (#1):** extended the transactional outbox this codebase already uses for RabbitMQ delivery (`OutboxEvent` + `OutboxDispatcherCron`, docs/CODE_REVIEW.md L-6) rather than building a second outbox mechanism. `persistRentalTx()` now writes an `OutboxEvent` (`routingKey: 'rental.poll.enqueue'`) in the same Serializable transaction as the Rental row. `create()`'s direct `enqueuePolling()` call remains as a low-latency fast path, guarded by a 2s timeout (found live: a fully-unreachable Redis leaves ioredis's own command promise pending indefinitely rather than rejecting, which would otherwise hang the whole request); its failure either way is not fatal — it's logged and swallowed, and on success it claims (`updateMany({ publishedAt: null })`) the outbox row itself so `OutboxDispatcherCron` (extended to branch on `routingKey` and call `pollingQueue.add()` for this one, instead of `EventsService.publish()`) never double-enqueues it. **The deterministic `jobId` (`poll_${rentalId}`) is intentionally scoped to only these two call sites** — `RentalsService`'s fast-path enqueue and the dispatcher's own retry of the same initial event — because they're the only pair racing two independent writers for the SAME first job. Every other `pollingQueue.add()` call (the processor's own repeated "still waiting, poll again" self-re-enqueue, the LTR re-poll, the post-RECEIVED auto-finish job, `resend()`) passes no jobId at all, letting BullMQ generate a fresh one every time, same as before this fix.
  - Live failure-simulation against the running dev stack (see Phase 5) caught **two** real bugs the mocked unit suite couldn't, both now fixed:
    1. BullMQ's `Job` class rejects any custom `jobId` containing `:` ("Custom Id cannot contain :", `node_modules/bullmq/dist/cjs/classes/job.js`) — the first draft's `poll:${rentalId}` silently failed on every single enqueue. Fixed by switching the separator to `poll_${rentalId}`.
    2. **Far more serious, and specific to this codebase's polling design:** the first draft applied the deterministic `jobId` to *every* `pollingQueue.add()` call, including the processor's own self-re-enqueue after each "still waiting" poll. Since that call runs from inside the currently-executing job's own `process()`, before BullMQ has necessarily finished marking that same job completed+removed, the re-add could — and, live, reliably did — get silently absorbed by BullMQ's own dedup (`addDelayedJob-6.lua`'s `EXISTS jobIdKey` check) as "already scheduled." The entire polling chain for a rental died silently after exactly one cycle, with zero errors logged anywhere, leaving the rental permanently `WAITING`. A live end-to-end HTTP test (create a rental, wait for the real background worker to charge it) is what surfaced this — a mocked `pollingQueue.add` can't reproduce BullMQ's real jobId-collision semantics. Fixed by removing the jobId from every self-rescheduling call, restoring it to only the two genuinely-racing sites above.
- **LTR SMS idempotency (#2):** `SmsCode` gained `@@unique([rentalId, code])` — the strongest dedup key actually available, since `ProviderStatusResult` (shared by every adapter) exposes no provider-native message id to key on instead. The LTR branch now writes via `createMany({ skipDuplicates: true })` and only creates the accompanying `sms.received` outbox event when a row was actually inserted, so a duplicate poll can't double-notify either. Verified empty on both `dicesms` and `dicesms_local` before adding — no backfill needed.
- **Admin audit logging (#3):** `AdminAuditService.log()` now catches and logs its own failures instead of throwing — covers all 28 non-financial call sites with one change, at the cost of a genuinely-failed audit row being lost (logged loudly, not silently). The one money-critical call site, `refundRental()`, uses a new `logDurable(tx, ...)` instead: it writes an `OutboxEvent` (`routingKey: 'admin.audit.log'`) inside the refund's own transaction, and `OutboxDispatcherCron` creates the real `AdminAuditLog` row afterward, with retry — a refund can never fail the caller's request over an audit-write problem, and the audit trail is never silently dropped either.
- **Route protection (#4):** `proxy.ts` flipped from an allow-list to a deny-list — `PUBLIC_ROUTES`/`PUBLIC_ROUTE_PREFIXES` name the exceptions, everything else defaults to requiring a session — and `config.matcher` changed from an enumerated path list to `'/((?!_next/static|_next/image|.*\\..*).*)'` (everything except static assets), since the matcher itself is a prerequisite allow-list Next.js won't even invoke the function for. `RoleGuard.tsx` now redirects to `/login` on a non-ok or failed `/api/me` call instead of defaulting to `'client'`.

**Consequence:** The outbox pattern is now the standard mechanism for "this DB write must durably imply that side effect eventually happens," used for three unrelated purposes (RabbitMQ delivery, BullMQ enqueue, audit logging) via one dispatcher branching on `routingKey` — a future durability need should extend `OutboxDispatcherCron.dispatchOne()` rather than invent a fourth mechanism. Route protection is now secure-by-default: a new page route requires no action to be protected, only an explicit addition to `PUBLIC_ROUTES` if it's meant to be public.

## ADR-006 — Phase 3 production hardening: input validation, fail-open auth, confirmation UX, pagination, permission-gating consistency, and honest error messages

**Date:** 2026-09-23
**Status:** Accepted

**Context:** A follow-up review (#5–#11) found seven medium-severity gaps left after ADR-005: a spending-cap bypass, a fail-open authorization guard, five admin components missing destructive-action confirmation, a pagination edge case, inconsistent staff/admin UI gating, and two public-facing forms that discarded real backend error messages.

**Decision:**
- **`max_price` validation (#5):** `LegacyApiQueryDto.max_price` was `@IsString() @MaxLength(20)` — no numeric check — so `legacy-api.controller.ts`'s `Number(query.max_price)` silently became `NaN` on malformed input, and `unitCostCents > NaN` is always `false`, disabling the spending cap instead of rejecting the request (the same bug ADR-005's audit flagged but didn't yet fix). Now `@Type(() => Number) @IsNumber() @IsPositive()`, matching `CreateRentalDto.maxPriceCents`'s own rule one layer down — `class-validator`'s `@IsNumber()` rejects `NaN`/`Infinity` by default. `RentalsService.resolveServiceAndUser()` also gained a defensive `Number.isFinite()` check on `dto.maxPriceCents` as a second layer, since this DTO is built by hand (bypassing `ValidationPipe`) in exactly the one place that had the bug. Live-verified against the real running endpoint: `abc`/`NaN`/`0`/`-5` all now `400`, `100` still creates a real rental.
- **`RolesGuard` fail-open (#6):** the "no `@Roles(...)` declared" branch returned `true` unconditionally. Audited every usage first (`AdminOnly()`/`StaffOrAdmin()` always attach a non-empty `@Roles(...)` alongside the guard; no controller anywhere applies `RolesGuard` raw) — confirmed safe to flip to deny-by-default (`ForbiddenException`), since a route needing "just logged in, no role restriction" already uses `JwtAuthGuard` alone and never references `RolesGuard`.
- **Google Sign-In / Contact form errors (#10, #11):** both previously discarded the backend's real error (`if (!res.ok) return;` / a hardcoded generic string on any failure). Both now use the existing `toErrorMessage()` helper (already used by `LoginForm`/`SignupForm`/`AddFundsModal`) and the same hand-rolled-fetch-plus-inline-`<p>` convention those forms already use — no new error-handling abstraction introduced. `ContactForm` additionally special-cases 429/5xx to a fixed friendly message rather than showing Nest's raw `ThrottlerException`/internal-error text verbatim, since those aren't messages written for end users the way a `ValidationPipe` 400 is.
- **Missing destructive-action confirmation (#7):** `AdminServicesClient`, `AdminBlogClient`, `AdminFaqClient`, `AdminFeaturesClient` (delete), and `AdminSettingsClient` (revoke admin access — the highest-risk one) all deleted/revoked on a single click. All five now use the existing `ConfirmDialog` component in exactly the pattern `AdminProvidersClient` already established — no new confirmation implementation.
- **Pagination stuck on an empty page (#8):** `usePaginatedList`'s `fetchList` (and `RentalsClient`/`ActiveRentalsTable`'s own hand-rolled equivalents, which don't use the shared hook) now check `items.length === 0 && page > 1` after every fetch and step back a page via the existing `setPage`, letting the same effect-triggered refetch mechanism already in place pick up the correction — self-terminating at page 1, cascades correctly through multiple emptied pages at once.
- **Staff/admin UI gating inconsistency (#9):** `AdminUsersClient`/`AdminPaymentsClient`'s existing `useCurrentRole()` + `canMutate = role !== 'staff'` pattern extended to the 9 admin components that lacked it (`AdminServicesClient`, `AdminProvidersClient`, `AdminFraudClient`, `AdminBlogClient`, `AdminFaqClient`, `AdminFeaturesClient`, `AdminCmsClient`, `AdminPagesClient`, `AdminSettingsClient`) — mutation controls hidden (not just disabled) for staff, matching the existing convention, backend authorization unchanged (already correctly enforced; this closes the UI/backend mismatch, not a real access bypass).

**Consequence:** No new shared abstractions were introduced — every fix reused an existing pattern already established elsewhere in the codebase (`toErrorMessage`, `ConfirmDialog`, `useCurrentRole`, the outbox's own conditional-`updateMany` idiom for `usePaginatedList`'s page-correction). The one new convention going forward: a numeric query param that feeds a financial comparison must use `@Type(() => Number)` + `@IsNumber()`/`@IsInt()` (see `common/dto/list-query.dto.ts` for the established precedent), never a bare `Number()` cast in a controller.
