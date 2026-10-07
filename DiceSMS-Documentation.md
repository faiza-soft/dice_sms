# DiceSMS - Complete Software Documentation

A complete, code-verified documentation set for DiceSMS - a virtual phone-number rental marketplace. Every claim was checked directly against the running codebase (routes, DTOs, guards, schema, env vars, tests, Dockerfiles) as of **Aug 29, 2026**, on branch `infra/mahbub`. Where something could not be confirmed, it is marked **Not implemented**, **Not found in repository**, or **Requires confirmation** rather than assumed.

> **Relationship to the older `docs/` files** (`MASTER_PLAN.md`, `srs/`, `COMPLETE_SOFTWARE_DOCUMENTATION.md`, etc.): those were written earlier in the project and have drifted from the current codebase in several places (see the FAQ near the end). This document supersedes them as the source of truth going forward.

> **Note for Notion:** after importing, use Notion's own **Table of Contents** block (type `/table of contents`) right under the title for clickable in-page navigation - it auto-builds from the headings below. The Mermaid diagrams (search "ERD" and "Architecture") import as plain code blocks in Notion; paste their content into a native Notion **Mermaid diagram** block if you want them rendered visually there.

## Table of Contents

- Part - Overview
- Part - Business
- Part - Architecture
- Part - Database
- Part - API
- Part - Frontend
- Part - Security
- Part - DevOps
- Part - Testing
- Part - Guides
- Part - Maintenance
- Part - Reference


---

# Part 1: Overview

## Project Overview

### Executive Summary

DiceSMS is a virtual phone-number rental marketplace for SMS/OTP verification. A user rents a temporary phone number tied to a specific online service (WhatsApp, Telegram, Facebook, etc.), receives the verification code sent to it, and is only charged if that code actually arrives. The platform is a **reseller** — it sources numbers wholesale from a backend SMS provider and resells access at a retail price; revenue is the margin between the two.

The codebase is a monorepo with three deployable applications sharing one PostgreSQL database: a NestJS backend, a single Next.js frontend (public site + client dashboard + admin dashboard via role-based route groups), and an Express backend-for-frontend scaffold for a future mobile app.

| | |
|---|---|
| **Project name** | DiceSMS (package name in code: `odosms`, `@odosms/backend`, `@odosms/frontend`) |
| **Version** | `0.1.0` (backend `0.0.1`, frontend `0.1.0`) — pre-1.0, active development |
| **Current stage** | MVP built and manually verified in a local Docker environment; **not yet deployed to a production domain** |
| **Repository** | monorepo, npm workspaces (`apps/*`) |

### Business Problem

Signing up for many online services requires a real phone number, which exposes users to spam, privacy loss, and account-security risk. Existing number-rental services in this market are historically unreliable — numbers going "dead" with no refund, or the service itself shutting down without notice.

### Business Solution

DiceSMS addresses this with one rule: **a rental is only charged once a verification code actually arrives.** If nothing arrives within the rental window, the rental expires automatically and the user is never charged. This removes the user's entire downside risk in a "get a number, hope it works" transaction.

### Product Vision

A phone-number rental platform reliable and transparent enough that a developer can build production automation on top of it (via the API) and an individual user can trust it for one-off account verification, without either ever worrying about being charged for a number that didn't work.

### Target Users

| User type | Description |
|---|---|
| Individual user | Rents one or a few numbers for personal account verification |
| Developer / automation user | Rents numbers programmatically in bulk via the API / API key |
| Admin / staff | Operates the platform — services, pricing, users, providers, payments, content |

### Target Market

General consumers and developers who need disposable phone numbers for SMS/OTP verification when signing up for third-party services, plus resellers who build their own tools on top of the API.

### Main Features

- Rent a number for a specific service; live status polling; auto-refund on timeout
- Wallet: crypto deposit (USDT, Bitcoin), peer-to-peer transfer, full transaction ledger
- Referral program with commission, cap, and attribution window
- Email+password and Google OAuth login, with optional 2FA (TOTP + QR)
- A full admin console (14 backend modules) covering services, users, providers, payments, and a CMS (blog, FAQ, features, static pages, announcement banner)
- A legacy, sms-activate/DaisySMS-compatible API surface for existing automation scripts
- A public marketing site with live pricing, blog, FAQ, and legal pages

### Key Benefits / Core Value Proposition

- **No code, no charge** — zero financial risk on a failed rental
- **Two API surfaces** — a modern session-based API for the dashboard, and a drop-in-compatible legacy API for scripts already written against the sms-activate/DaisySMS convention
- **Full operational control** — every user-facing action (ban, refund, price change) is mirrored to an audit log

### What This Document Set Covers

See `README.md` at the root of `docs/` for the full documentation index. This section (`01-overview`) is the entry point; `02-business` through `12-reference` go progressively deeper into requirements, architecture, data, APIs, operations, and reference material.

## Business Requirements Document

### Business Objectives

1. Generate revenue from the margin between wholesale number cost and retail rental price.
2. Build user trust through a zero-risk billing model ("no code, no charge"), to drive repeat usage in a market where competitors have a reputation for unreliable refunds.
3. Support both individual users (dashboard) and automated/bulk users (API) from one platform.
4. Keep the platform operable by non-engineers via a full admin console.

### Business Problems Addressed

- Users don't want to expose a real phone number to third-party signups.
- Existing rental services in this market are unreliable (dead numbers, no refund) or have shut down outright, leaving user balances stranded.
- Developers automating account creation need a stable, scriptable API, not just a web UI.

### Business Requirements

| ID | Requirement | Why it exists | Who uses it | When | Business rule |
|---|---|---|---|---|---|
| BR-01 | No charge until a code is received | Removes the user's financial risk on a "dead number" | All users | Every rental | See Business Logic — balance debited only on `RECEIVED` |
| BR-02 | Per-service retail pricing, admin-controlled | Lets the business set margin independent of wholesale cost | Admin | Service creation/edit | Retail price never derived automatically from wholesale cost |
| BR-03 | Wallet is crypto-funded | Avoids card-processor fees and chargeback risk | All users | Deposit flow | Only USDT (TRC-20) and Bitcoin via NOWPayments today |
| BR-04 | Referral commission | Incentivizes user-driven growth | Referrer | On a referred user's charged rental | 5% commission, $1,000 lifetime cap per referral, 40-day attribution window |
| BR-05 | Two-tier admin access | Lets support staff triage without risking mutation | Staff, Admin | Admin console access | `staff` = read-only; `admin` = full control |
| BR-06 | Automation-compatible API | Lets existing scripts (written for the sms-activate/DaisySMS convention) work against this platform unmodified | Developers/resellers | API integration | See `05-api/endpoints.md` |

### Functional Requirements

See `product-requirements.md` for the full feature list broken out by priority, and `scope.md` for in/out-of-scope status.

### Non-Functional Requirements

| Category | Requirement |
|---|---|
| Performance | Background rental-status polling every 3 seconds, server-side (never blocks the user's browser) |
| Concurrency | 20 simultaneous active rentals per account by default, admin-adjustable |
| Security | Argon2 password hashing, JWT (httpOnly cookie) sessions, server-side role re-verification on every request, CORS allowlist enforced at boot, webhook HMAC signature verification |
| Auditability | Every sensitive admin action (ban, balance adjustment, role grant) is written to `AdminAuditLog` |
| Data integrity | All monetary values stored as integer cents; the transaction ledger is append-only |

### Business Rules

The full, detailed rule set (rental lifecycle, pricing, wallet/ledger, roles, referral, provider selection, failure handling) is documented in `02-business/features.md` to avoid duplicating it here — this document defines *why* those rules exist; that one defines exactly *what* they do.

### Business Constraints

- Deposits are crypto-only; no card/PayPal processor is integrated (Not implemented).
- Numbers are sourced from one live provider at a time in the current deployment; the multi-provider abstraction exists in code but automatic failover between multiple *simultaneously active* providers has not been exercised in production (Requires confirmation before relying on it operationally).
- No native mobile app exists yet — only its backend-for-frontend.

### Assumptions

- The business accepts crypto-only funding as sufficient for the current stage (explicit product decision, not a technical limitation of the payment gateway interface, which is provider-agnostic).
- `ADMIN_EMAILS` (an environment variable) is an acceptable admin-bootstrap mechanism at this scale; a full admin-management UI exists in the admin console (`/admin/settings`) as the primary path, with the env var as a break-glass fallback.

### Dependencies

- A wholesale SMS provider account with a real API key (`sms-man` is the primary coded adapter — see `03-architecture/backend-architecture.md`).
- A NOWPayments account (crypto payment gateway) for real deposits.
- A Postmark or Resend account for outbound transactional email, or the platform silently falls back to logging emails instead of sending them (Not production-viable — see `11-maintenance/known-limitations.md`).

### Success Criteria

Not formally defined in the repository (**Not found in repository**) — no KPI targets, growth targets, or revenue targets are recorded in code or docs. Recommend the business define these explicitly (e.g. target margin %, rental success rate, monthly active renters) — see `12-reference/roadmap.md`.

### KPIs

**Not found in repository.** No analytics/metrics collection exists yet beyond what an admin can see live in the admin console (user count, active rentals, revenue — via `/admin/overview`).

## Product Requirements Document

### Product Vision

A phone-number rental platform where the billing model itself is the trust mechanism: nothing is charged unless the rental actually works. Built to serve both a self-service dashboard user and a fully automated API integrator from the same account and balance.

### Personas / User Types

| Persona | Goals | Pain points addressed |
|---|---|---|
| **Individual user** | Verify one account quickly, cheaply, without exposing a real number | Doesn't want to pay for a number that never received a code |
| **Developer / reseller** | Rent numbers programmatically at scale | Needs a stable, documented, script-compatible API — not just a UI |
| **Referrer** | Earn passive income by bringing in new users | Needs a trackable link and a transparent earnings ledger |
| **Admin** | Run day-to-day operations without touching code | Needs to adjust prices, resolve disputes, and manage users from a UI |
| **Staff** | Support/triage without risk of accidental mutation | Needs visibility (users, payments, referrals, audit log) without edit access |

### User Goals

- Individual user: get a working number and a code, fast, and only pay if it worked.
- Developer: integrate once, keep using existing sms-activate-style automation.
- Admin: see the business's live state (users, revenue, provider health) and act on it from one screen.

### User Journeys

Full journey diagrams are in `02-business/user-journeys.md`. Summary:

- **Signup → Rent → Receive**: signup → dashboard → pick a service → rent → poll → code received (charged) or timeout (not charged)
- **Wallet**: dashboard → wallet → deposit (crypto) or transfer → balance updates
- **Referral**: profile/referrals page → copy link → shared → referred signup → commission accrues on their rentals
- **Admin**: login → `/admin` overview → a specific module (services, users, providers, payments, CMS) → action → audit log entry

### Feature Requirements & Priority

| Feature | Priority | Status |
|---|---|---|
| Rent a number, live status, auto-refund on timeout | Must Have | Built |
| Wallet — crypto deposit, P2P transfer, ledger | Must Have | Built |
| Email+password auth, session management | Must Have | Built |
| Google OAuth login | Should Have | Built |
| Two-factor authentication (TOTP) | Should Have | Built |
| Legacy sms-activate-compatible API | Must Have | Built |
| Admin: services/pricing, users, providers, payments | Must Have | Built |
| Admin: CMS (blog, FAQ, features, pages, banner) | Should Have | Built |
| Referral program | Should Have | Built |
| Public marketing site (landing, pricing, blog, legal) | Must Have | Built |
| Long-Term Rental (auto-renew, daily billing) | Should Have | **Not implemented** — schema fields exist, no billing logic |
| Multi-provider automatic failover (live, simultaneous) | Could Have | Architecture exists; only one provider active in current config |
| Fraud/risk automated detection | Could Have | **Not implemented** — manual ban/adjust only |
| Card / PayPal payment | Could Have | **Not implemented** |
| Native mobile app | Future | **Not implemented** — only the backend-for-frontend scaffold exists |
| Webhook delivery to end users | Future | **Not implemented** — data model exists, no delivery logic |
| Push notifications | Future | Partially built on the mobile-bff side (FCM pipeline coded); no client app consumes it yet |

### Acceptance Criteria (representative)

**Rent a number**
- Given sufficient balance and an active service, renting returns a `WAITING` rental with a phone number within the request/response cycle.
- Given a code arrives within the rental window, status becomes `RECEIVED`, balance is debited by exactly the service's price, and the code is visible to the user.
- Given no code arrives within the window, status becomes `EXPIRED` and balance is unchanged.
- Given the account already holds 20 active rentals, a new request is rejected with `TOO_MANY_ACTIVE_RENTALS`.

**Wallet deposit**
- Given a valid amount ≥ the minimum, a deposit request returns a pay address and amount for the selected currency (USDT or BTC).
- Given a valid, signature-verified webhook confirms payment, the balance is credited exactly once, even if the webhook is delivered more than once.

Full endpoint-level request/response and error contracts are in `05-api/endpoints.md`.

## System Scope

### In Scope (Currently Built &amp; Verified)

- User signup/login (email+password, Google OAuth), JWT session management, optional 2FA (TOTP + QR)
- Password reset, email verification flow (email delivery falls back to a log line if `RESEND_API_KEY`/`RESEND_FROM_EMAIL` aren't set — see Known Limitations)
- Rent a number for a specific service; live status; cancel while waiting; auto-expiry with no charge
- Wallet: crypto deposit (USDT TRC-20, Bitcoin via NOWPayments), peer-to-peer transfer, full transaction ledger with search/filter
- Rental history and spending statistics
- Public service catalog with live pricing
- API key generation + a legacy sms-activate/DaisySMS-compatible API surface
- Referral program (commission, cap, attribution window)
- Admin console: services/pricing, users, providers, payments (incl. manual refund and CSV export), referrals, service suggestions, audit log, settings
- Admin CMS: blog (rich-text editor), FAQ, features, static pages, announcement banner
- Public marketing website: landing, pricing, features, API docs page, blog, FAQ, about, contact, status, suggest-a-service, referral program page, legal pages

### Out of Scope (Intentionally Not Supported)

- Native mobile application (only the Express backend-for-frontend scaffold exists, with a push-notification pipeline already wired to Firebase Cloud Messaging on the backend side — no client app consumes it)
- Long-Term Rental billing (`isLtr`/`autoRenew` fields exist in the schema; no cron or billing logic reads them)
- Card / PayPal payments (crypto-only; the product UI shows these as "Coming Soon")
- Automated fraud/risk detection (only manual ban/adjust exists in Admin → Users)
- Outbound webhook delivery to end users (`Webhook` model exists; no delivery worker exists)
- Push notification delivery to an actual device (`PushDevice` model and the mobile-bff's FCM pipeline exist; nothing currently registers a device, since no mobile client exists)
- Simultaneous multi-provider active failover in production (the router/adapter architecture supports it; only one provider is configured active at a time today)
- CI/CD pipeline (no `.github/workflows` or equivalent exists — **Not found in repository**)

### Future Scope (Candidate, Not Committed)

These are architecturally plausible given the existing code, but are **recommendations**, not planned commitments:

- Activating a second provider adapter for real failover
- Building the React Native client against the existing mobile-bff
- Card payment processor integration
- Automated fraud detection rules on top of the existing `Rental`/`Transaction`/`User` data
- A CI pipeline running the existing Jest test suite on every pull request

See `12-reference/roadmap.md` for a prioritized version of this list.


---

# Part 2: Business

## Feature Documentation

Every feature below is verified against the actual backend service/controller and frontend page implementing it. Business rules referenced here are the single source of truth for feature behavior — other documents link back to this file rather than repeating it.

---

### Authentication

**Purpose:** Let a user create an account and establish an identified session.
**Actors:** Guest → User.
**Preconditions:** None for signup; a valid, unbanned account for login.
**Inputs:** Email + password (signup/login), or a Google ID token (OAuth), optionally a 6-digit TOTP code if 2FA is enabled.
**Process:** Password is hashed with argon2. On success, a JWT (7-day expiry, carries `sub`, `email`, `role`, `tokenVersion`) is issued and stored in an httpOnly `odosms_token` cookie. Google sign-in verifies the ID token server-side and finds-or-creates the account by the Google-verified email.
**Business rules:** A banned account (`isBanned: true`) cannot log in. If 2FA is enabled, login without a valid TOTP code fails with `TWO_FACTOR_REQUIRED`. Logging out (or a password reset) bumps `User.tokenVersion`, which instantly invalidates every previously-issued token for that account — no session store needed.
**DB entities:** `User`, `PasswordResetToken`, `EmailVerificationToken`.
**APIs:** `POST /auth/signup`, `POST /auth/login`, `POST /auth/google`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/refresh`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `POST /auth/verify-email`, `POST /auth/2fa/setup|enable|disable`.
**Frontend screens:** `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify-email`, 2FA panel on `/profile`.
**Success behavior:** Session cookie set, redirect to `/dashboard` (or `/admin` for admin/staff).
**Error behavior:** `401 Invalid email or password`; `401 TWO_FACTOR_REQUIRED` (frontend then shows a code-entry step, not a generic error).
**Permissions:** Public (unauthenticated) except `/auth/me`, `/auth/logout`, 2FA endpoints, which require a valid session.
**Edge cases:** A stale token issued before a `tokenVersion` bump passes the frontend's lightweight edge check (`proxy.ts`, no DB round-trip) but is rejected by the backend's `JwtStrategy` (which does check the DB) — the user sees protected pages load but API calls 401 until they log in again.

---

### Rental (Rent a Number)

**Purpose:** The platform's core transaction — rent a phone number for a specific service and receive a verification code.
**Actors:** User (via dashboard or API key).
**Preconditions:** Sufficient balance is *not* checked at creation (see business rule below); account not banned; fewer than the account's `rentalLimit` (default 20) active rentals.
**Inputs:** `serviceCode`, optional `areaCode`, `carrier`, `maxPriceCents`.
**Process:** `ProviderRouterService` selects an active provider account by priority, requests a number from it, and creates a `Rental` row with status `WAITING`. A background worker (`RentalPollingProcessor`) polls the provider for that rental's status every 3 seconds. When a code arrives, the rental moves to `RECEIVED`, the price is deducted from the user's balance, a `Transaction` (`RENTAL_CHARGE`) is written, and — if the renting user was referred within the last 40 days — a `REFERRAL_COMMISSION` transaction is credited to their referrer.
**Business rules:** Balance is **not** debited at creation — only on `RECEIVED`. If nothing arrives within the rental's expiry window (service-specific, default derived from `Service.rentMinutes`), the rental auto-expires with zero charge. `maxPriceCents`, if set, rejects the rental with `MAX_PRICE_EXCEEDED` rather than renting above the caller's stated ceiling.
**DB entities:** `Rental`, `Service`, `ProviderAccount`, `ProviderServiceMap`, `SmsCode`, `Transaction`, `Referral`.
**APIs:** `POST /rentals`, `GET /rentals`, `GET /rentals/history`, `POST /rentals/:id/cancel` — plus the legacy `getNumber`/`getStatus`/`setStatus` actions on `GET /stubs/handler_api.php`.
**Frontend screens:** `/dashboard` (rent + active rentals table), `/history` (full history).
**Success behavior:** `201` with the rental's id, service name, phone number, cost, and expiry.
**Error behavior:** `NOT_ENOUGH_BALANCE`, `BAD_SERVICE` (unknown/inactive service), `MAX_PRICE_EXCEEDED`, `TOO_MANY_ACTIVE_RENTALS` — each a distinct, predefined reason, never a raw provider/system error.
**Permissions:** Any authenticated, unbanned user; also reachable via API key on the legacy surface.
**Edge cases:** A provider failure at creation time is caught and surfaces as `NO_NUMBERS` on the legacy API rather than a 500; a concurrent-rental race that would exceed `rentalLimit` is rejected at the database level, not just in application code.

---

### Wallet — Deposit

**Purpose:** Let a user add funds to their balance.
**Actors:** User.
**Preconditions:** Amount ≥ the platform minimum ($5).
**Inputs:** `amountCents`, `payCurrency` (`usdttrc20` or `btc`).
**Process:** `WalletService.createDeposit` calls the NOWPayments gateway to create a payment, storing a `PendingDeposit` (status `WAITING`). The gateway later posts a signed webhook (`POST /wallet/deposit/webhook`); once its HMAC-SHA512 signature is verified and status is `finished`, the balance is credited and a `DEPOSIT` transaction is written.
**Business rules:** A webhook that arrives more than once (normal for gateway retries) never double-credits — an already-`FINISHED` `PendingDeposit` is not reprocessed.
**DB entities:** `PendingDeposit`, `Transaction`, `User.balanceCents`.
**APIs:** `POST /wallet/deposit`, `POST /wallet/deposit/webhook` (gateway-only, no user auth — authenticated by HMAC signature instead).
**Frontend screens:** `/wallet` — "Add Funds" modal (preset/custom amount, USDT/BTC selector).
**Success behavior:** Returns a pay address/amount for the user to send to; balance updates once the webhook lands.
**Error behavior:** Missing/invalid HMAC signature → `401 Unauthorized`, webhook silently ignored (not retried by us, relies on the gateway's own retry).
**Permissions:** Any authenticated user (the create-deposit call); the webhook itself is unauthenticated by session, authenticated by signature.
**Edge cases:** Card and PayPal are presented in the UI as disabled "Coming Soon" options — selecting them is not possible; only `usdttrc20`/`btc` are accepted server-side (`class-validator` `@IsIn`).

### Wallet — Transfer

**Purpose:** Move balance from one user to another.
**Process:** Atomic database transaction — debit sender, credit recipient (found by email), two `Transaction` rows (`TRANSFER_OUT`/`TRANSFER_IN`).
**Business rules:** Sender must have `transfersEnabled` (off by default), cannot send to self, must have sufficient balance — enforced with a conditional `UPDATE ... WHERE balanceCents >= amount` so two concurrent transfers can't both pass a stale balance check.
**APIs:** `POST /wallet/transfer`.
**Error behavior:** `TRANSFERS_DISABLED`, `CANNOT_TRANSFER_TO_SELF`, `NOT_ENOUGH_BALANCE`, `404 Recipient not found`.
**Known gap:** no code path anywhere (no self-service toggle, no admin control) ever sets `transfersEnabled` to `true` — verified by search. The feature is fully built and tested (see `../09-testing/testing.md`) but **unreachable by any real user today**. See `../11-maintenance/known-limitations.md`.

---

### Referral Program

**Purpose:** Reward existing users for bringing in new ones.
**Actors:** Referrer (existing user), Referred (new signup).
**Preconditions:** Signup includes a valid `referralCode`.
**Process:** A `Referral` row links referrer → referred at signup. On every `RENTAL_CHARGE` against the referred user within 40 days of their signup, the referrer is credited 5% of that charge as a `REFERRAL_COMMISSION` transaction, up to a $1,000 lifetime cap for that referral relationship.
**DB entities:** `Referral`, `User.referralCode`/`referredById`, `Transaction`.
**APIs:** Referral attribution happens inside `POST /rentals` (rental creation flow); earnings are read via `GET /wallet` (transaction history) and the admin's `GET /admin/referrals`.
**Frontend screens:** `/referrals` (own link + earnings), `/admin/referrals` (payout oversight).
**Business rules:** No commission after the 40-day window or past the $1,000 cap; commission is only ever a percentage of an actually-charged rental, never of a deposit or a failed rental.

---

### Admin — Users

**Purpose:** Operational control over user accounts.
**Actors:** Admin (full), Staff (read-only).
**Process:** Search/paginate users; adjust balance (writes both a `Transaction` and an `AdminAuditLog` entry); ban/unban; override `rentalLimit`; grant/revoke `admin`/`staff` role.
**APIs:** `GET /admin/users`, `GET /admin/users/export` (CSV), `PATCH /admin/users/:id`.
**Frontend screens:** `/admin/users`.
**Permissions:** `AdminOnly()` for the mutating `PATCH`; `StaffOrAdmin()` for the read `GET`s.

### Admin — Services &amp; Pricing

**Purpose:** Control the retail service catalog and pricing.
**Process:** Create/edit a `Service` (name, code, retail price), map it to a `ProviderAccount` with that provider's wholesale cost.
**APIs:** `GET/POST /admin/services`, `PATCH /admin/services/:id`.
**Business rules:** Wholesale cost is never exposed to end users; only used for the admin's own margin visibility.

### Admin — Providers

**Purpose:** Manage which wholesale SMS suppliers are active and in what priority order.
**Process:** Toggle `isActive`, set `priority` (lower tried first) per `ProviderAccount`.
**APIs:** `GET /admin/providers`, `PATCH /admin/providers/:id`.
**Business rules:** `ProviderRouterService` reads this live — toggling a provider inactive here immediately stops new rentals from routing to it.

### Admin — Payments

**Purpose:** Oversight of every transaction, and manual refunds.
**Process:** Filterable transaction list; CSV export; issue a manual `RENTAL_REFUND` against a specific rental (guarded against double-refunding via `Rental.refundedAt`).
**APIs:** `GET /admin/payments`, `GET /admin/payments/export`, `POST /admin/payments/rentals/:rentalId/refund`.

### Admin — CMS (Blog, FAQ, Features, Pages, Banner)

**Purpose:** Let non-engineers publish and edit site content without a deploy.
**Process:** Blog posts get a server-generated slug (from title, collision-safe) and are published immediately by default; a toggle takes a post down without deleting it. FAQ/Features are simple ordered CRUD lists with an active flag. Static pages (About, Terms, Privacy) and the site-wide announcement banner are single-row-per-slug/-singleton content blocks.
**APIs:** `admin/blog`, `admin/cms/faq`, `admin/cms/features`, `admin/cms/pages`, `admin/cms` (banner) — all `AdminOnly()`.
**Frontend screens:** `/admin/cms/*`; public-facing at `/blog`, `/faq`, `/features`, `/about`, `/terms`, `/privacy-policy`.

---

### Legacy API (sms-activate/DaisySMS-compatible)

**Purpose:** Let existing automation scripts, written against the sms-activate/DaisySMS query-string convention, work against this platform by only changing the base URL and key.
**Actors:** Developer/reseller.
**Preconditions:** A valid `api_key` (generated once from `/profile`, only its hash stored server-side afterward).
**Process:** A single `GET /stubs/handler_api.php?action=...` endpoint dispatches on the `action` query parameter to `getBalance`, `getNumber`, `getStatus`, `setStatus`, `getPrices` — each a thin translation layer over `RentalsService`/`ServicesService`, returning the sms-activate-style plain-text response format (e.g. `ACCESS_NUMBER:<id>:<phone>`, `STATUS_OK:<code>`).
**Business rules:** This surface never accepts a JWT; `JwtAuthGuard`-protected routes never accept an `api_key` — the two auth mechanisms are fully separate by design.
**Not implemented on this surface:** `getExtraActivation` (requesting a second code on an already-used number) and `api/ltrs`/`setAutoRenew` (long-term rental management) — no code exists for either.

## User Roles

DiceSMS defines three roles in `Role` (Prisma enum: `user`, `staff`, `admin`) plus an implicit unauthenticated "Guest" state. There is no "Super Admin", "Manager", "Vendor", or "Moderator" role in the codebase — inventing them here would misrepresent the system.

### Guest (unauthenticated)

- Can browse the public marketing site, pricing, blog, FAQ, legal pages.
- Can sign up or log in.
- Cannot access `/dashboard`, `/wallet`, `/admin`, or any authenticated API route (redirected to `/login` by `apps/frontend/src/proxy.ts`; rejected `401` by the backend regardless of the frontend redirect).

### User (`role: user`)

- The default role on signup.
- Accesses `/dashboard`, `/wallet`, `/history`, `/stats`, `/referrals`, `/profile`.
- Can rent numbers, manage their own wallet, view their own history/stats, manage their own referral link, and manage their own profile/2FA/API key.
- Cannot access anything under `/admin/*` — the frontend middleware redirects a `user` role away from `/admin/*` back to `/dashboard`, and the backend independently rejects it.

### Staff (`role: staff`)

- A read-only admin-console role, layered on top of `user`.
- Can view `/admin` (Overview), `/admin/users`, `/admin/payments`, `/admin/referrals`, `/admin/audit-log` — enforced by the `StaffOrAdmin()` guard on those specific read endpoints.
- **Cannot mutate anything** — every write endpoint (`POST`/`PATCH`/`PUT`/`DELETE` under `/admin/*`) is `AdminOnly()`, which staff does not satisfy.
- The admin sidebar UI itself hides mutating controls for a staff session (a UX convenience — the backend guard is the actual security boundary).

### Admin (`role: admin`)

- Full control: every `/admin/*` module — services/pricing, users (including ban, balance adjustment, role grants), providers, payments (including manual refunds), CMS, settings, referral oversight, audit log.
- Also has an env-var-based break-glass path: any email listed in `ADMIN_EMAILS` is treated as `admin` even if its `User.role` column says otherwise — a safety net so a bad database state or an accidentally-revoked role can never fully lock the deployment operator out. `role: staff` has no such fallback.

### Role Resolution

A user's effective role is computed at login/session-refresh time (`AuthService.roleOf`):

```
if User.role === 'admin' → admin
else if User.role === 'staff' → staff
else if User.email ∈ ADMIN_EMAILS (env var) → admin
else → user
```

Role is carried in the JWT payload and re-verified against the database on every guarded backend request (`JwtStrategy` looks up the live `User.role`/`tokenVersion`/`isBanned`, not just what the token claims) — so a role change or a ban takes effect on the very next request, not just the next login.

See `permissions.md` for the full module-by-module permission matrix.

## Permission Matrix

Verified directly against each controller's guards (`@AdminOnly()` / `@StaffOrAdmin()` at the class level, with a handful of endpoints re-restricted to admin-only at the method level via `@Roles('admin')` even inside an otherwise staff-readable controller).

### Client-Facing Modules

| Module | Guest | User | Staff | Admin |
|---|:---:|:---:|:---:|:---:|
| Browse public site / pricing / blog | ✓ | ✓ | ✓ | ✓ |
| Sign up / log in | ✓ | — | — | — |
| Rent a number | ✗ | ✓ | ✓ (as a user) | ✓ (as a user) |
| Manage own wallet (deposit/transfer) | ✗ | ✓ | ✓ | ✓ |
| Manage own referral link | ✗ | ✓ | ✓ | ✓ |
| Manage own profile / 2FA / API key | ✗ | ✓ | ✓ | ✓ |

### Admin Console Modules

| Module | Endpoint(s) | Staff | Admin |
|---|---|:---:|:---:|
| Overview | `GET /admin/overview` | ✓ view | ✓ view |
| Users — view | `GET /admin/users`, `/export` | ✓ view | ✓ view |
| Users — ban/adjust/role-grant | `PATCH /admin/users/:id` | ✗ | ✓ mutate |
| Payments — view | `GET /admin/payments`, `/export` | ✓ view | ✓ view |
| Payments — refund | `POST /admin/payments/rentals/:id/refund` | ✗ | ✓ mutate |
| Referrals — view | `GET /admin/referrals` | ✓ view | ✓ view |
| Audit log — view | `GET /admin/audit-log` | ✓ view | ✓ view |
| Services &amp; pricing | `admin/services/*` | ✗ | ✓ full |
| Providers | `admin/providers/*` | ✗ | ✓ full |
| Service suggestions | `admin/suggestions/*` | ✗ | ✓ full |
| Blog CMS | `admin/blog/*` | ✗ | ✓ full |
| FAQ / Features / Pages CMS | `admin/cms/*` | ✗ | ✓ full |
| Announcement banner | `admin/cms/banner` | ✗ | ✓ full |
| Settings (site + admin management) | `admin/settings/*` | ✗ | ✓ full |

**Legend:** "view" = read-only (`GET`); "mutate" = create/update/delete; "full" = every CRUD operation on the module, all admin-only.

### Guard Implementation Notes

- `AdminOnly()` = `JwtAuthGuard` + `RolesGuard` + `@Roles('admin')` — every write-capable admin module.
- `StaffOrAdmin()` = same guards, `@Roles('staff', 'admin')` — applied at the controller class level on Users/Payments/Referrals/Audit-Log/Overview so staff can view them.
- Where a controller is class-level `StaffOrAdmin()` but contains a genuinely dangerous mutation (`AdminUsersController.adjust`, `AdminPaymentsController.refundRental`), that single method carries its own `@Roles('admin')`, which overrides the class-level roles for that method only (`RolesGuard` uses NestJS's `getAllAndOverride`, so the closer-scoped decorator wins). This means the same controller can safely expose read access to staff while keeping its one mutating action admin-only.
- Every guard re-checks the **live** database row (`JwtStrategy.validate`) — a role change, ban, or `tokenVersion` bump (logout) takes effect on the very next request, not on next login.
- The legacy API (`/stubs/handler_api.php`) uses a completely separate guard (`ApiKeyGuard`) — it is not part of this role system at all; it authenticates by `api_key` and only ever acts as the calling user (never staff/admin-scoped).

## User Journeys

### Signup &amp; First Rental

```mermaid
flowchart LR
    A[Visit public site] --> B[/signup/]
    B --> C{Auth method}
    C -->|Email+password| D[Argon2 hash, JWT issued]
    C -->|Google Sign-In| D
    D --> E[/dashboard/]
    E --> F[Pick a service, Rent Number]
    F --> G[Rental: WAITING]
    G --> H{Code arrives<br/>within window?}
    H -->|Yes| I[RECEIVED — balance debited]
    H -->|No, timeout| J[EXPIRED — no charge]
```

### Wallet — Deposit

```mermaid
flowchart LR
    A[/wallet/] --> B[+ Add Funds]
    B --> C[Choose amount + USDT/BTC]
    C --> D[NOWPayments pay address returned]
    D --> E[User sends crypto]
    E --> F[Gateway posts signed webhook]
    F --> G{Signature valid?}
    G -->|Yes| H[Balance credited, DEPOSIT transaction]
    G -->|No| I[401, deposit stays pending]
```

### Referral

```mermaid
flowchart LR
    A[Existing user] --> B[/referrals — copy link/]
    B --> C[New user signs up via link]
    C --> D[Referral row created]
    D --> E[Referred user rents &amp; is charged]
    E --> F{Within 40-day window<br/>and under $1,000 cap?}
    F -->|Yes| G[Referrer earns 5% commission]
    F -->|No| H[No commission]
```

### Admin Operations

```mermaid
flowchart LR
    A[/login as admin or staff/] --> B[/admin — Overview/]
    B --> C{Which module?}
    C --> D[Users: view, ban, adjust*]
    C --> E[Services: pricing]
    C --> F[Providers: activate/priority]
    C --> G[Payments: refund*, export]
    C --> H[CMS: blog/FAQ/features/pages]
    D --> I[AdminAuditLog entry written]
    G --> I
```
*Mutating actions (adjust, refund) are admin-only — staff can reach the same screens read-only. See `permissions.md`.

### Legacy API Integration (Developer)

```mermaid
flowchart LR
    A[Generate API key on /profile] --> B[Script calls action=getNumber]
    B --> C[ACCESS_NUMBER:id:phone]
    C --> D[Poll action=getStatus every 3s]
    D --> E{Code ready?}
    E -->|Yes| F[STATUS_OK:code]
    E -->|No| D
```


---

# Part 3: Architecture

## System Architecture

### Overview

Three deployable applications, one shared PostgreSQL database, coordinated through RabbitMQ (domain events) and Redis/BullMQ (scheduled work).

```mermaid
flowchart TB
    Browser["Browser"] -->|HTTPS| Frontend["Next.js frontend<br/>(apps/frontend, port 3001)<br/>public site + client dashboard + admin dashboard"]
    Frontend -->|REST, server-side| Backend["NestJS backend<br/>(apps/backend, port 3000)"]
    MobileApp["Future mobile app<br/>(not yet built)"] -.->|planned| BFF["Express mobile-bff<br/>(apps/mobile-bff, port 4001)"]
    BFF --> Backend
    Backend --> DB[("PostgreSQL")]
    Backend --> MQ["RabbitMQ<br/>domain events (sms.received)"]
    Backend --> Redis[("Redis / BullMQ<br/>3s rental polling, deposit-expiry cron")]
    MQ --> BFF
    BFF --> FCM["Firebase Cloud Messaging"]
    Backend --> Provider["Wholesale SMS providers<br/>(mock / sms-man / tellabot)"]
    Backend --> NOWPayments["NOWPayments<br/>(crypto deposits)"]
    Backend --> Resend["Resend<br/>(transactional email)"]
```

### Applications

| App | Path | Stack | Role |
|---|---|---|---|
| Backend | `apps/backend` | NestJS + Prisma | All business logic, REST API, legacy sms-activate-compatible API |
| Frontend | `apps/frontend` | Next.js 16 (single app) | Public site + client dashboard + admin dashboard, split by role-based route groups (`(public)`, `(client)`, `(admin)`) |
| Mobile BFF | `apps/mobile-bff` | Express.js | Backend-for-frontend for a future mobile app — push pipeline built, no client app exists yet |

### Data &amp; Messaging Layer

- **Database:** PostgreSQL, accessed only through Prisma (no raw SQL string concatenation anywhere in the codebase).
- **Domain events:** RabbitMQ topic exchange `odosms.events` — currently publishes one event, `sms.received`, consumed by the mobile-bff's push pipeline.
- **Scheduled/delayed work:** Redis + BullMQ — the 3-second rental-status poller and the pending-deposit-expiry cron.
- **Cache:** No separate caching layer beyond Redis's use for BullMQ — **Not implemented** as a general-purpose read cache.

### External Services

| Service | Purpose | Integration point |
|---|---|---|
| A wholesale SMS provider (SMS-Man live, or a mock in dev) | Sourcing rentable numbers | `apps/backend/src/provider/adapters/*` |
| NOWPayments | Crypto deposit processing | `apps/backend/src/wallet/gateways/nowpayments.gateway.ts` |
| Google OAuth | Social login | `apps/backend/src/auth/auth.service.ts` (`loginWithGoogle`) |
| Resend | Password reset / verification email | `apps/backend/src/mail/mail.service.ts` — falls back to logging if unconfigured |
| Firebase Cloud Messaging | Mobile push delivery | `apps/mobile-bff/src/services/firebase.ts` — built, unused (no client registers a device yet) |

### Request Lifecycle (Backend)

```
Client → Helmet + CORS allowlist → global ValidationPipe (whitelist/transform)
       → Route guard (JwtAuthGuard / ApiKeyGuard / none for public routes)
       → RolesGuard (if @Roles(...) present) → Controller → Service → Prisma → PostgreSQL
       → Response DTO (hand-shaped, never a raw Prisma row with sensitive fields)
```

### Authentication Boundary

Two independent, non-interchangeable authentication surfaces:

1. **Session (JWT, httpOnly cookie)** — the dashboard's own API, verified independently by the frontend's edge middleware (`proxy.ts`, for UX redirects only) and the backend's `JwtStrategy` (the real security boundary, with a live database check).
2. **API key** — the legacy sms-activate-compatible surface only, via `ApiKeyGuard`. Never accepted on JWT-guarded routes and vice versa.

See `backend-architecture.md` and `../07-security/security.md` for detail.

## Frontend Architecture

`apps/frontend` — a single Next.js 16 App Router application (not three separate apps), split internally by route group.

### Routing

```
apps/frontend/src/app/
├── (public)/   → /, /pricing, /login, /signup, /blog, ...   — no auth required
├── (client)/   → /dashboard, /wallet, /history, /stats,      — any logged-in user
│                 /referrals, /profile
├── (admin)/    → /admin, /admin/services, /admin/users, ...  — role === admin/staff
└── api/        → Route Handlers — this app's own /api/* proxy layer
```

Route-group folders `(public)`, `(client)`, `(admin)` do not appear in the URL and enforce nothing by themselves — they exist to give each area its own `layout.tsx`. **The actual access-control boundary is `src/proxy.ts`**, Next.js middleware that:
1. Reads the `odosms_token` httpOnly cookie.
2. Verifies it with `jose` (edge-compatible) against the same `JWT_SECRET` the backend signs with.
3. Redirects to `/login` (with a `?redirect=` back-link) if there's no valid session on a `(client)`/`(admin)` route.
4. Redirects a non-admin/staff session away from `/admin/*`, and an admin/staff session away from the `(client)` area, to keep each role in its own space.

This check is edge-only (no database round-trip) — it is a UX convenience, not the real security boundary. The backend re-verifies every request independently against the live database.

### Server + Client Component Pattern

The established convention throughout the app: a **server** `page.tsx` does an authenticated `backendFetch()` (attaching the session cookie as a Bearer token server-side) for the initial data, then passes it as props into a `'use client'` leaf component that self-manages subsequent interaction (pagination, search, mutations). This keeps the initial page load server-rendered while avoiding a full client-side data-fetching waterfall for it.

### API Client Layer

The frontend never calls the NestJS backend directly from browser code for authenticated data. Instead:
- `apps/frontend/src/app/api/**/route.ts` — this app's own Route Handlers, which read the httpOnly cookie server-side and forward to the backend (`backendFetch()`/`proxyToBackend()` in `src/lib/serverApi.ts`).
- Client components call this app's own `/api/*` routes with `fetch()`, never the backend's `NEXT_PUBLIC_API_URL` directly for anything requiring auth — the raw JWT is never exposed to client-side JavaScript.
- A small number of genuinely public, unauthenticated reads (e.g. the pricing page's live service list) fetch `NEXT_PUBLIC_API_URL` directly from the browser.

### State Management

`zustand` (`src/stores/`), two stores:
- `walletStore` — balance + transactions, with a shared polling interval (`useWalletPolling()`) so multiple components (TopBar, dashboard stats, wallet page) share one network request instead of each polling independently.
- `rentalsStore` — the active-rentals list, same shared-polling pattern.

### Authentication Handling (Client Side)

- `useCurrentRole()` hook — fetches `/api/me`, returns `'user' | 'staff' | 'admin' | null` (`null` = unknown/loading, deliberately treated as "show everything" to avoid a flash of hidden controls).
- `RoleGuard` component — renders children optimistically, only swaps to a loading state + redirect if a role mismatch is detected client-side after the fact (the middleware already caught the common case before the page even rendered).

### Forms &amp; Validation

Plain controlled React forms with inline `useState`; server-side validation (`class-validator` on the backend DTOs) is the actual source of truth — the frontend does not duplicate a separate validation schema library.

### UI System

Tailwind CSS (v4 syntax), no separate component library. Shared primitives live directly in `src/components/`: `Modal.tsx`, `TablePagination.tsx`, `StatCard.tsx`, `ToggleSwitch.tsx`, `Avatar.tsx`, `icons.tsx` (hand-authored SVG icon set), plus area-specific folders (`components/admin/`, `components/dashboard/`, `components/marketing/`).

### Design System Conventions (established, not enforced by tooling)

- Admin tables: search box (left) + Add button (right, create-capable resources) + sticky-header scrollable body + bottom pagination with a page-size selector.
- Sidebar active-item highlight: `bg-slate-800` (a muted dark tone against the `bg-slate-950` sidebar background), not a bright accent color.
- Icon buttons over text-link actions in table action columns, with `title`/`aria-label` for accessibility.

### Rendering Strategy

Server-Side Rendering (SSR) for the initial load of every authenticated page (via the server `page.tsx` + `backendFetch()` pattern above); no Static Site Generation (SSG) is used for authenticated content. Public marketing pages are also server-rendered per-request (`cache: 'no-store'` on their data fetches) rather than statically generated at build time — **confirms live pricing/content, at the cost of not using Next.js's static optimization**.

### Performance Notes

- Route-based code splitting is inherent to the Next.js App Router — the admin bundle is not shipped to a public-site visitor.
- No explicit image-optimization strategy beyond Next.js defaults was found in the admin/blog cover-image flow (**Requires confirmation** whether `next/image` vs. plain `<img>` is used consistently — cover images were implemented as plain `<img>` tags in the blog feature).

## Backend Architecture

`apps/backend` — NestJS, modular monolith (one deployable, organized into feature modules — not microservices).

### Module Inventory

| Module | Files | Purpose |
|---|---|---|
| `admin` | 44 | 14 controller/service pairs — the entire admin console API |
| `auth` | 21 | Signup/login/2FA/Google OAuth/sessions, guards, decorators |
| `wallet` | 10 | Deposit, transfer, transaction ledger, NOWPayments gateway |
| `provider` | 7 | `ProviderAdapter` interface, 3 adapters, router service |
| `rentals` | 6 | Rental creation/cancel/history, the polling processor |
| `common` | 4 | Shared DTO (`ListQueryDto`), CSV helper, an email-normalization decorator |
| `services`, `pages`, `features`, `faq`, `blog`, `banner` | 3 each | Public read-only surfaces mirroring their admin CMS counterpart |
| `prisma`, `mail`, `legacy-api`, `events` | 2 each | Infrastructure/integration modules |
| `suggestions` | 4 | Public "suggest a service" submission |
| `queue` | 1 | BullMQ module registration |
| `webhooks`, `push-devices` | 0 | **Empty — not implemented.** Directories exist, not registered in `app.module.ts` |

### Request Lifecycle

```
Client
  → Helmet (security headers)
  → CORS allowlist check (boot-time-resolved from CORS_ORIGIN)
  → Global ValidationPipe (whitelist: true, forbidNonWhitelisted: true, transform: true)
  → Guard: JwtAuthGuard (session routes) | ApiKeyGuard (legacy API) | none (public routes)
  → RolesGuard (only if @Roles(...) is present — admin/staff modules)
  → Controller (thin — parameter extraction, delegates to a Service)
  → Service (business logic, Prisma calls, possibly a $transaction)
  → Response (hand-shaped DTO/object — Prisma's own row is never returned as-is)
```

### Guards &amp; Decorators

| Name | Type | Purpose |
|---|---|---|
| `JwtAuthGuard` | Guard | Requires a valid session JWT; delegates to Passport's `jwt` strategy |
| `ApiKeyGuard` | Guard | Requires a valid `?api_key=`; used only by `LegacyApiController` |
| `RolesGuard` | Guard | Requires the session's role to be in the route's `@Roles(...)` metadata |
| `AdminOnly()` | Composite decorator | `JwtAuthGuard` + `RolesGuard` + `@Roles('admin')` |
| `StaffOrAdmin()` | Composite decorator | Same guards, `@Roles('staff', 'admin')` |
| `@CurrentUser()` | Param decorator | Injects the JWT payload (`sub`, `email`, `role`, `tokenVersion`) |
| `@CurrentApiUser()` | Param decorator | Injects the full `User` row loaded by `ApiKeyGuard` |

### DTOs &amp; Validation

29 DTO files under `src/**/dto/`, each using `class-validator` decorators. The global `ValidationPipe` rejects any request body field not declared on the target DTO (`forbidNonWhitelisted: true`) — an unrecognized field is a `400`, never silently dropped or coerced.

### Background Processing

| Name | Trigger | Purpose |
|---|---|---|
| `RentalPollingProcessor` | Every 3 seconds (BullMQ, per active rental) | Polls the assigned provider for a code; on success debits balance, credits referral commission, publishes `sms.received` |
| `PendingDepositExpiryCron` | Scheduled (`@nestjs/schedule`) | Expires stale pending crypto deposits |

### Provider Abstraction

```
interface ProviderAdapter { getNumber(), getStatus(), cancel(), getPrices() }
```

Three implementations exist: `MockProviderAdapter` (dev/test, no real API calls), `SmsManAdapter` (primary, real API), `TellabotAdapter` (secondary, has its own unit test). `ProviderRouterService` selects an adapter from active `ProviderAccount` rows ordered by `priority` — this is the layer a new provider (e.g. one of the ones only mentioned in older planning docs, not coded) would be added behind, without touching rental/wallet business logic.

### Legacy API Layer

`LegacyApiController` (`GET /stubs/handler_api.php`) is a thin translation layer — it owns no business logic of its own, only maps sms-activate-style `action=` query parameters onto `RentalsService`/`ServicesService` calls and formats their result as the expected plain-text response. See `../02-business/features.md#legacy-api` for the full action list.

### Events

One RabbitMQ topic exchange (`odosms.events`), one published routing key today: `sms.received` (consumed by the mobile-bff's push pipeline). `EventsService` degrades gracefully — if RabbitMQ is unreachable at boot, events are logged and dropped rather than crashing the app.

### Error Handling

NestJS's built-in exception filters translate thrown exceptions (`BadRequestException`, `UnauthorizedException`, `ForbiddenException`, `NotFoundException`, etc.) into their corresponding HTTP status + a structured JSON body. The legacy API layer additionally maps internal error messages onto sms-activate-style string codes (`mapRentalError` in `LegacyApiController`) so external scripts never see a raw exception message.

## Technology Stack

Versions below are read directly from each app's `package.json` (`^`-pinned ranges as declared in the repo, not necessarily the exact resolved version).

### Backend (`apps/backend`)

| Layer | Technology | Version | Purpose |
|---|---|---|---|
| Framework | NestJS | `^11.0.1` | Core application framework |
| Language | TypeScript | `^5.7.3` | |
| ORM | Prisma / `@prisma/client` | `^5.22.0` | Schema, migrations, type-safe queries |
| Database | PostgreSQL | (via `DATABASE_URL`) | Primary datastore |
| Auth | `@nestjs/jwt`, `passport`, `passport-jwt` | `^11.0.2` / `^0.7.0` / `^4.0.1` | JWT session auth |
| Password hashing | `argon2` | `^0.41.1` | |
| 2FA | `otplib` | `^13.5.0` | TOTP generation/verification |
| OAuth | `google-auth-library` | `^10.9.1` | Google Sign-In ID token verification |
| Validation | `class-validator`, `class-transformer` | `^0.14.1` / `^0.5.1` | DTO validation pipeline |
| Rate limiting | `@nestjs/throttler` | `^6.5.0` | Global request throttling |
| Security headers | `helmet` | `^8.0.0` | |
| Messaging | `amqplib`, `amqp-connection-manager` | `^0.10.4` / `^4.1.14` | RabbitMQ domain events |
| Queue | `bullmq`, `@nestjs/bullmq`, `ioredis` | `^5.28.0` / `^11.0.5` / `^5.4.1` | Scheduled/delayed jobs (polling, deposit expiry) |
| Scheduling | `@nestjs/schedule` | `^12.0.1` | Cron |
| HTTP client | `axios` | `^1.7.7` | Provider, payment-gateway, Postmark &amp; Resend API calls |
| API docs | `@nestjs/swagger` | `^11.4.7` | Auto-generated OpenAPI at `/docs` |
| Testing | `jest`, `ts-jest`, `supertest` | `^30.0.0` / `^29.2.5` / `^7.0.0` | Configured; 4 spec files exist today |

### Frontend (`apps/frontend`)

| Layer | Technology | Version | Purpose |
|---|---|---|---|
| Framework | Next.js | `16.3.1` | App Router, Server + Client Components |
| UI library | React | `19.2.8` | |
| Language | TypeScript | (shared root config) | |
| Styling | Tailwind CSS | (via `globals.css`, v4 syntax) | |
| State | `zustand` | `^5.0.15` | `walletStore`, `rentalsStore` (shared polling) |
| Auth (edge) | `jose` | `^5.9.6` | Edge-compatible JWT verification in `proxy.ts` |
| Rich text | `@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/extension-link`, `@tiptap/pm` | `^3.30.5` | Admin blog editor |
| Sanitization | `isomorphic-dompurify` | `^3.19.0` | Sanitizing rendered blog HTML |
| QR codes | `qrcode` | `^1.5.4` | Client-generated 2FA setup QR |
| Toasts | `sonner` | `^2.0.8` | |
| Testing | **Not found in repository** | — | No frontend test files exist |

### Mobile BFF (`apps/mobile-bff`)

| Layer | Technology | Version | Purpose |
|---|---|---|---|
| Framework | Express | `^4.21.1` | |
| Push | `firebase-admin` | `^12.7.0` | FCM delivery |
| Messaging | `amqplib` | `^0.10.4` | Consumes `sms.received` from RabbitMQ |
| Auth | `jsonwebtoken` | `^9.0.2` | Verifies the same JWT the backend/frontend issue |
| Security | `helmet`, `cors`, `express-rate-limit` | `^8.0.0` / `^2.8.5` / `^7.4.1` | |
| Logging | `pino`, `pino-http` | `^9.5.0` / `^10.3.0` | Structured logs |
| Testing | **Not found in repository** | — | No test files exist |

### Infrastructure

| Layer | Technology | Purpose |
|---|---|---|
| Containerization | Docker + Docker Compose | Every service isolated; `docker-compose.yml` for local dev |
| Message broker | RabbitMQ | Domain events |
| Cache / queue backend | Redis | BullMQ job storage |
| Database | PostgreSQL 16 (`postgres:16-alpine` in `docker-compose.yml`) | |
| API documentation | Swagger/OpenAPI (`@nestjs/swagger`) | Auto-generated at `/docs` on the backend |
| CI/CD | **Not implemented** | No `.github/workflows` or equivalent exists |


---

# Part 4: Database

## Database Overview

- **Engine:** PostgreSQL 16 (`postgres:16-alpine` in local Docker; production version **Requires confirmation**).
- **Access:** Exclusively through Prisma ORM (`@prisma/client` `^5.22.0`) — no raw SQL string concatenation exists anywhere in the codebase, so classic SQL injection is structurally not possible in the current code.
- **Schema source of truth:** `apps/backend/prisma/schema.prisma`.
- **Tables:** 21 models, mapped with explicit `@@map(...)` to `snake_case` table names.
- **Money:** every monetary field is an `Int` counted in **cents** (e.g. `balanceCents`, `costCents`) — never a float, to avoid rounding bugs.
- **Primary keys:** every table uses a `String @id @default(uuid())`, except the two intentional singleton-row tables (`AnnouncementBanner`, `SiteSetting`), which use a fixed string PK (`"singleton"`) instead.

### Table Inventory

| Table | Purpose |
|---|---|
| `users` | Accounts — auth, balance, role, 2FA, referral code |
| `services` | The rentable service catalog and retail pricing |
| `provider_accounts` | Wholesale SMS supplier accounts |
| `provider_service_map` | Per-service wholesale cost, per provider |
| `rentals` | Every number rental and its lifecycle |
| `sms_codes` | Codes received against a rental |
| `transactions` | The append-only balance ledger |
| `referrals` | Referrer↔referred relationships and lifetime earnings |
| `webhooks` | User-configured webhook URLs — **model exists, no delivery logic uses it** |
| `push_devices` | Registered mobile push tokens — **model exists, nothing writes to it yet** |
| `pending_deposits` | In-flight crypto deposits awaiting gateway confirmation |
| `faq_items`, `features`, `blog_posts`, `static_pages` | CMS content |
| `announcement_banner`, `site_settings` | Singleton site-wide settings rows |
| `password_reset_tokens`, `email_verification_tokens` | Single-use, time-limited tokens |
| `admin_audit_log` | Record of every sensitive admin action |
| `service_suggestions` | Public "suggest a service" submissions |

See `schema.md` for full column-level detail and `relationships.md` for the ER diagram.

## Database Schema

Column-level detail for every table, taken directly from `apps/backend/prisma/schema.prisma`. `?` after a type = nullable. Default values shown where declared.

### `users`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| email | string, **unique** | |
| passwordHash | string | argon2 |
| balanceCents | int, default 0 | |
| apiKeyHash | string?, **unique** | sha256 hash; raw key never stored |
| rentalLimit | int, default 20 | admin-adjustable |
| referralCode | string, **unique**, default `cuid()` | |
| referredById | string? → `users.id` | self-relation |
| transfersEnabled | bool, default false | |
| newIpConfirmation | bool, default true | |
| isBanned | bool, default false | |
| role | enum `Role` (`user`/`staff`/`admin`), default `user` | |
| tokenVersion | int, default 0 | bumped on logout/reset — invalidates prior JWTs |
| emailVerifiedAt | datetime? | |
| twoFactorSecret | string? | |
| twoFactorEnabled | bool, default false | |
| deletedAt | datetime? | soft-delete marker |
| createdAt / updatedAt | datetime | |

### `services`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| name | string | |
| code | string, **unique** | |
| basePriceCents | int | retail price |
| ltrDailyPriceCents | int? | for long-term rental — **field unused, no billing logic reads it** |
| multipleSms | bool, default false | |
| rentMinutes | int, default 7 | |
| isActive | bool, default true | |
| createdAt | datetime | |

### `provider_accounts`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| providerName | string, **unique** | |
| apiKeyEncrypted | string | |
| liveBalanceCents | int, default 0 | |
| priority | int, default 100 | lower = tried first |
| isActive | bool, default true | |
| healthStatus | string, default `"unknown"` | `healthy` / `degraded` / `down` |
| createdAt | datetime | |

### `provider_service_map`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| serviceId | uuid → `services.id` | |
| providerAccountId | uuid → `provider_accounts.id` | |
| providerServiceCode | string | the provider's own code for this service |
| providerCostCents | int | wholesale cost — never shown to end users |
| — | **unique** (serviceId, providerAccountId) | |

### `rentals`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| userId | uuid → `users.id` | |
| serviceId | uuid → `services.id` | |
| providerAccountId | uuid → `provider_accounts.id` | |
| providerActivationId | string | the provider's own rental/activation id |
| phoneNumber | string | |
| status | enum `RentalStatus` (`WAITING`/`RECEIVED`/`CANCELLED`/`EXPIRED`/`FINISHED`), default `WAITING` | |
| costCents | int | |
| areaCode | string? | |
| carrier | string? | |
| isLtr | bool, default false | **unused — no LTR billing logic** |
| autoRenew | bool, default false | **unused — same** |
| refundedAt | datetime? | guards against double-refunding |
| expiresAt | datetime | |
| createdAt | datetime | |
| — | **unique** (providerAccountId, providerActivationId) | |
| — | index (userId, status) | |

### `sms_codes`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| rentalId | uuid → `rentals.id` | |
| code | string | |
| fullText | string? | |
| receivedAt | datetime | |

### `transactions`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| userId | uuid → `users.id` | |
| type | enum `TransactionType` (`DEPOSIT`/`TRANSFER_IN`/`TRANSFER_OUT`/`RENTAL_CHARGE`/`RENTAL_REFUND`/`REFERRAL_COMMISSION`/`ADMIN_ADJUSTMENT`) | |
| amountCents | int | signed — negative for a charge |
| balanceAfterCents | int | snapshot, not recomputed |
| meta | json? | shape varies by type (`service`, `rentalId`, `toEmail`, `fromEmail`, `adminId`, ...) |
| createdAt | datetime | |
| — | index (userId, createdAt) | |

### `referrals`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| referrerId | uuid → `users.id` | |
| referredId | uuid → `users.id`, **unique** | one referral record per referred user |
| totalEarnedCents | int, default 0 | |
| createdAt | datetime | |

### `webhooks` — Not implemented (delivery)

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| userId | uuid → `users.id` | |
| url | string | |
| secretHash | string | |
| isActive | bool, default true | |
| createdAt | datetime | |

### `push_devices` — Not implemented (registration)

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| userId | uuid → `users.id` | |
| deviceToken | string, **unique** | |
| platform | enum `PushPlatform` (`IOS`/`ANDROID`) | |
| createdAt | datetime | |

### `pending_deposits`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| userId | uuid → `users.id` | |
| gatewayPaymentId | string, **unique** | |
| amountCents | int | |
| status | enum `DepositStatus` (`WAITING`/`CONFIRMING`/`FINISHED`/`FAILED`/`EXPIRED`), default `WAITING` | |
| createdAt / updatedAt | datetime | |

### `faq_items` / `features`

Both: `id`, a content column or two (`category`/`question`/`answer` for FAQ; `icon`/`title`/`body` for Features), `sortOrder` (default 0), `isActive` (default true), `createdAt`/`updatedAt`.

### `static_pages`

| id | slug (**unique**) | title | content (default `""`) | updatedAt |

### `blog_posts`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| slug | string, **unique** | server-generated from title at creation, never regenerated |
| title, excerpt, content | string | |
| coverImageUrl | string? | |
| isPublished | bool, default **true** | new posts are live immediately |
| publishedAt | datetime? | |
| createdAt / updatedAt | datetime | |

### `announcement_banner` / `site_settings` — singleton tables

Both use a fixed PK (`id = "singleton"`) so admin writes and public reads both always target the same row: `message`/`isEnabled` for the banner; `siteName`/`supportEmail` for settings.

### `password_reset_tokens` / `email_verification_tokens`

Both: `id`, `userId` → `users.id`, `tokenHash` (**unique**), `expiresAt`, `usedAt?`, `createdAt`.

### `admin_audit_log`

| id | adminId | action (string) | target (string?) | meta (json?) | createdAt |

### `service_suggestions`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| name | string | |
| note | string? | |
| submittedEmail | string? | |
| userId | uuid? → `users.id` | nullable — a logged-out visitor can also suggest |
| status | enum `SuggestionStatus` (`PENDING`/`APPROVED`/`REJECTED`), default `PENDING` | |
| createdAt | datetime | |
| reviewedAt | datetime? | |
| — | index (status, createdAt) | |

## Entity Relationships (ERD)

Core revenue-flow entities — the ones at the center of the business. See `schema.md` for every column and the remaining, mostly-independent CMS/audit tables.

```mermaid
erDiagram
    USER ||--o{ RENTAL : "rents"
    USER ||--o{ TRANSACTION : "owns ledger"
    USER ||--o{ PENDING_DEPOSIT : "initiates"
    USER ||--o{ REFERRAL : "refers (as referrer)"
    USER ||--o| REFERRAL : "was referred (as referred)"
    USER ||--o{ WEBHOOK : "configures"
    USER ||--o{ PUSH_DEVICE : "registers"
    SERVICE ||--o{ RENTAL : "rented as"
    SERVICE ||--o{ PROVIDER_SERVICE_MAP : "priced via"
    PROVIDER_ACCOUNT ||--o{ PROVIDER_SERVICE_MAP : "priced via"
    PROVIDER_ACCOUNT ||--o{ RENTAL : "fulfills"
    RENTAL ||--o{ SMS_CODE : "receives"

    USER {
        uuid id PK
        string email UK
        int balanceCents
        string role
        string referralCode UK
        bool twoFactorEnabled
        bool isBanned
    }
    SERVICE {
        uuid id PK
        string name
        string code UK
        int basePriceCents
        bool isActive
    }
    PROVIDER_ACCOUNT {
        uuid id PK
        string providerName UK
        int liveBalanceCents
        int priority
        bool isActive
    }
    PROVIDER_SERVICE_MAP {
        uuid id PK
        int providerCostCents
    }
    RENTAL {
        uuid id PK
        string phoneNumber
        string status
        int costCents
        datetime expiresAt
    }
    SMS_CODE {
        uuid id PK
        string code
        datetime receivedAt
    }
    TRANSACTION {
        uuid id PK
        string type
        int amountCents
        int balanceAfterCents
    }
    REFERRAL {
        uuid id PK
        int totalEarnedCents
    }
    PENDING_DEPOSIT {
        uuid id PK
        int amountCents
        string status
    }
```

### Cardinality Summary

| Relationship | Cardinality | Enforced by |
|---|---|---|
| User → Rental | one-to-many | FK `rentals.userId` |
| User → Transaction | one-to-many | FK `transactions.userId` |
| User → Referral (as referrer) | one-to-many | FK `referrals.referrerId` |
| User → Referral (as referred) | one-to-**one** | FK `referrals.referredId`, unique |
| User → User (self, referral attribution) | one-to-many | FK `users.referredById` |
| Service ↔ ProviderAccount | many-to-many | via `provider_service_map`, unique on the pair |
| ProviderAccount → Rental | one-to-many | FK `rentals.providerAccountId` |
| Rental → SmsCode | one-to-many | FK `sms_codes.rentalId` — a service marked `multipleSms` can receive more than one code per rental |

### CMS &amp; Support Tables (not on the diagram)

`FaqItem`, `Feature`, `StaticPage`, `BlogPost`, `AnnouncementBanner`, `SiteSetting`, `AdminAuditLog`, `ServiceSuggestion`, `PasswordResetToken`, `EmailVerificationToken` — each independent or with a simple optional FK to `User` (`ServiceSuggestion.userId` only). None of them participate in the rental/wallet transaction graph above.

## Database Normalization

The schema is normalized to 3NF for its transactional core, with two deliberate denormalizations for correctness and audit reasons.

### 1NF

Every column holds a single, atomic value. The one exception is `Transaction.meta` (JSON) — see "Intentional Denormalization" below.

### 2NF

Every non-key column depends on the whole primary key. No composite primary keys exist in the schema (every table uses a single-column uuid PK), so 2NF is satisfied trivially everywhere except the join table `provider_service_map`, whose non-key column (`providerCostCents`) depends on the full (`serviceId`, `providerAccountId`) pair it's unique on, not on either alone.

### 3NF

No non-key column depends on another non-key column. Example: `Rental.costCents` is captured **at rental time** rather than being derived by joining to `Service.basePriceCents` at read time — this is deliberate (see below), not a normalization violation, since it represents a historical fact (the price *at the time of that rental*), not a duplicate of the service's current price.

### Intentional Denormalization

| Field | Why it's denormalized | Consequence accepted |
|---|---|---|
| `Rental.costCents` | Captures the price actually charged at rental time | A later change to `Service.basePriceCents` never retroactively changes a past rental's recorded cost |
| `Transaction.balanceAfterCents` | A snapshot of the balance immediately after this transaction | Removes the need to sum the entire ledger to answer "what was the balance on date X" — trades storage for read simplicity on an append-only table |
| `Transaction.meta` (JSON) | Different transaction types need different metadata (a rental's service name, a transfer's counterparty email, an admin's id) | No single fixed shape — the tradeoff for one flexible column instead of five mostly-null ones |
| `Referral.totalEarnedCents` | A running total, rather than summing every `REFERRAL_COMMISSION` transaction for that referral on every read | Must be kept in sync wherever a commission is credited (currently only one code path does this — `rental-polling.processor.ts`) |

### Data Integrity Rules

- **Money is never a float** — always an integer count of cents, eliminating an entire class of rounding-related integrity bugs.
- **The transaction ledger is append-only** — no code path updates or deletes a `Transaction` row after creation.
- **Balance changes are atomic** — `WalletService.transfer` uses a conditional `updateMany` (`WHERE balanceCents >= amount`) inside a `$transaction`, not a read-then-write, so two concurrent operations can't both pass a stale check and overdraw a balance.
- **Soft delete, not hard delete** — `User.deletedAt` preserves rental/transaction history for audit purposes; no code path issues a hard `DELETE` on a `users` row.

### Referential Integrity

Enforced by Prisma's own foreign-key relations (backed by real Postgres foreign keys) on every relation in `relationships.md` — no orphaned-row cleanup logic exists because the database itself rejects a row that would violate a foreign key.

## Database Indexes

Every index below is declared explicitly in `schema.prisma` (Prisma also creates an implicit unique index for every `@id` and `@unique` column, not re-listed here individually beyond noting which columns carry one).

### Explicit Composite/Query Indexes

| Table | Columns | Type | Purpose |
|---|---|---|---|
| `rentals` | `(userId, status)` | Index | Optimizes "this user's currently active (WAITING) rentals" — checked on every new rental request to enforce the concurrency limit, and rendered on the dashboard |
| `transactions` | `(userId, createdAt)` | Index | Optimizes the wallet transaction history query (per-user, newest first, paginated) |
| `service_suggestions` | `(status, createdAt)` | Index | Optimizes the admin suggestions queue (pending-first, ordered) |

### Unique Constraints (also function as indexes)

| Table | Columns | Purpose |
|---|---|---|
| `users` | `email` | Login lookup, prevents duplicate accounts |
| `users` | `apiKeyHash` | Legacy API key lookup |
| `users` | `referralCode` | Referral link resolution |
| `services` | `code` | Service lookup by code (used constantly — every rental, every legacy API call) |
| `provider_accounts` | `providerName` | |
| `provider_service_map` | `(serviceId, providerAccountId)` | Prevents duplicate wholesale-cost mappings for the same service+provider pair |
| `rentals` | `(providerAccountId, providerActivationId)` | Prevents creating a duplicate local rental row for the same upstream provider activation |
| `referrals` | `referredId` | Enforces one referral record per referred user |
| `push_devices` | `deviceToken` | |
| `pending_deposits` | `gatewayPaymentId` | Deposit lookup on webhook arrival |
| `blog_posts`, `static_pages` | `slug` | Public URL lookup |
| `password_reset_tokens`, `email_verification_tokens` | `tokenHash` | Token lookup on reset/verify |

### Query Patterns These Support

- **Rental creation** (`(userId, status)`): counting active rentals to enforce `rentalLimit` before allowing a new one.
- **Wallet page / Payments** (`(userId, createdAt)`): the paginated, filterable transaction ledger — the highest-traffic read query in the app given wallet polling.
- **Legacy API** (`services.code` unique index): every `getNumber`/`getPrices` call resolves a service by its code.
- **Admin suggestions queue** (`(status, createdAt)`): showing pending suggestions first without a full table scan.

### Not Indexed (Notable)

- `Rental.status` alone (only as part of the `(userId, status)` composite) — an admin-wide "all WAITING rentals across every user" query (used by `AdminOverviewService.getStats`) is a full-table count, not an indexed lookup. At current data volume this is not a measured problem (**Requires confirmation** at higher scale).
- No full-text search index exists anywhere — service/blog search is a simple `contains` filter, not a dedicated search index. See `../06-frontend/data-flow.md` and `12-reference/faq.md` for how search is actually implemented today.

## Database Migrations

### Strategy

Prisma Migrate, with migration files committed to the repository under `apps/backend/prisma/migrations/`. Local development uses `npx prisma migrate dev`; see `../08-devops/deployment.md` for the production command (`migrate deploy`), which is different and must be used instead.

### Migration History (in order)

| Migration | What it added |
|---|---|
| `20260824070801_init` | Initial schema — users, services, providers, rentals, transactions, referrals, webhooks, push devices, pending deposits |
| `20260827072102_add_announcement_banner` | `announcement_banner` singleton table |
| `20260827075649_add_admin_role_and_site_settings` | `User.role`, `site_settings` singleton table |
| `20260827094555_add_faq_items` | `faq_items` |
| `20260827095435_add_features` | `features` |
| `20260827100523_add_static_pages` | `static_pages` |
| `20260827101952_add_blog_posts` | `blog_posts` |
| `20260827103822_add_password_reset_tokens` | `password_reset_tokens` |
| `20260829060436_normalize_user_email_case` | Data migration — normalizes existing email casing |
| `20260829060601_add_rental_activation_uniqueness` | Adds the `(providerAccountId, providerActivationId)` unique constraint on `rentals` |
| `20260829063345_add_auth_rbac_suggestions_features` | `Role.staff`, `email_verification_tokens`, `service_suggestions`, TOTP fields (`twoFactorSecret`/`twoFactorEnabled`), `tokenVersion` |
| `20260829080207_blog_cover_image_and_default_published` | `blog_posts.coverImageUrl`, default-published behavior |

12 migrations total, all authored between Aug 24–29, 2026 — consistent with an active, single-sprint MVP build.

### Data Migrations

Only one migration in the list above (`normalize_user_email_case`) is a data migration rather than a pure schema change — it rewrites existing `email` values rather than only altering table structure. **Requires confirmation** of its exact transformation logic before relying on it as a template for a future data migration; read its SQL directly under `apps/backend/prisma/migrations/20260829060436_normalize_user_email_case/` before reusing the pattern.

### Rollback Strategy

**Not implemented as an automated process.** Prisma Migrate does not generate down-migrations by default, and none were found in this repository. A rollback today means either:
1. Restoring the pre-migration database backup (see `../08-devops/backup-recovery.md`), or
2. Hand-authoring and applying a new forward migration that reverses the change.

### Production Migration Considerations

Per `../08-devops/deployment.md` and the project's own `docs/PRODUCTION_RELEASE_CHECKLIST.md`:
- Use `npx prisma migrate deploy`, never `migrate dev`, against a production database.
- Take a backup **immediately before** running migrations — this is the one to restore from if a migration itself fails partway.
- Migrations have not yet been run against a real production database as of this writing (**the platform is not yet deployed to production** — see `../01-overview/scope.md`).


---

# Part 5: API

## API Overview

DiceSMS exposes **two separate API surfaces**, deliberately non-interchangeable:

| Surface | Base | Auth | Consumers |
|---|---|---|---|
| **Core REST API** | Backend root (e.g. `http://localhost:3000` in dev) | JWT session cookie (or Bearer token) | The dashboard frontend, primarily |
| **Legacy API** | `GET /stubs/handler_api.php` | `?api_key=` query param | External automation scripts written for the sms-activate/DaisySMS convention |

Interactive OpenAPI/Swagger documentation for the Core REST API is auto-generated and served at **`/docs`** on the running backend (`SwaggerModule.setup('docs', app, document)` in `main.ts`) — the Legacy API is deliberately excluded from it (`@ApiExcludeController()`), since it's a stable external contract documented by convention, not part of the evolving REST surface.

### Response Conventions

- Core REST API: JSON, using NestJS's default success/error envelope (no custom wrapper — a successful response is the resource itself or a paginated `{ items, total, page, limit, pageCount }` shape for list endpoints).
- Legacy API: `text/plain`, sms-activate-style colon-delimited strings (e.g. `ACCESS_NUMBER:<id>:<phone>`) or a bare status word (`STATUS_OK`, `BAD_ACTION`).

### Pagination

List endpoints across admin and wallet/rentals modules share one query shape (`ListQueryDto`): `page`, `limit`, `search` — returning `{ items, total, page, limit, pageCount }`. See `endpoints.md` for which endpoints support it.

### Versioning

**Not implemented.** There is no `/v1/` prefix or API-version header — the Core REST API is unversioned. The Legacy API is implicitly "versioned" by convention compatibility with the sms-activate/DaisySMS API shape, not by an explicit version string.

### Full Endpoint List

See `endpoints.md`. Authentication mechanics are in `authentication.md`. Standard error shapes are in `errors.md`. The one real webhook (inbound, from the payment gateway) is in `webhooks.md`.

## API Authentication

### Session-Based Auth (Core REST API)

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

### Google OAuth

```
POST /auth/google
{ "idToken": "<Google ID token, obtained client-side via Google Identity Services>" }
```
The backend verifies the ID token's signature and audience server-side (`google-auth-library`, `OAuth2Client.verifyIdToken`) against `GOOGLE_CLIENT_ID`. On a verified, email-verified Google account, it finds or creates a matching `User` by email and issues a session identically to a password login. An account created this way gets a random, never-shared password hash (the column is required) — it can only ever be accessed via Google sign-in afterward, not by setting a password. Disabled entirely (the button doesn't render) until `NEXT_PUBLIC_GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_ID` are configured.

### Two-Factor Authentication (TOTP)

1. `POST /auth/2fa/setup` (authenticated) → generates a TOTP secret, returns `{ secret, otpauthUrl }`. The frontend renders `otpauthUrl` as a QR code **entirely client-side** (`qrcode` npm package) — the secret is never transmitted anywhere except this one response.
2. `POST /auth/2fa/enable` with a `{ code }` from the user's authenticator app — verified with `±30s` clock-drift tolerance before 2FA is actually turned on (confirms the app is really working before committing).
3. `POST /auth/2fa/disable` requires the account password as confirmation.
4. Login then requires a valid `code` alongside email/password (see above).

### API Key (Legacy API)

```
GET /stubs/handler_api.php?action=getBalance&api_key=<key>
```
- Generated once, from the dashboard (`POST /auth/api-key/regenerate`), shown **in full exactly once** — only its sha256 hash is stored server-side afterward, matching the same pattern used for password hashes.
- Authenticates via `ApiKeyGuard`, completely separate from the JWT system — an API key is never accepted on a JWT-guarded route, and a JWT is never accepted on the legacy surface.
- A banned account's key is rejected (`BANNED`).

### Password Reset

```
POST /auth/forgot-password  { "email": "..." }
POST /auth/reset-password   { "token": "...", "newPassword": "..." }
```
Always responds identically whether or not the email exists (`"If an account with that email exists, a reset link has been sent."`) — prevents email enumeration. The reset token is single-use, hashed at rest, expires after 1 hour. Resetting a password also bumps `tokenVersion`, logging out every existing session on that account.

### Email Verification

```
POST /auth/verify-email  { "token": "..." }
```
Best-effort, sent automatically on signup — a failed send does not block account creation. The account is fully usable before verification; verifying is optional but recommended (no feature is gated behind it in the current build — **Requires confirmation** if the business wants to change this).

## API Endpoints

All paths are relative to the backend root. Auth column: **Public** (no guard), **Session** (`JwtAuthGuard`, any logged-in user), **Staff+** (`StaffOrAdmin()`), **Admin** (`AdminOnly()`), **API key** (`ApiKeyGuard`), **Webhook** (gateway signature, no user auth).

### Auth (`/auth`)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/auth/signup` | Public | Create an account |
| POST | `/auth/login` | Public | Email+password (+2FA code if enabled) login |
| POST | `/auth/google` | Public | Google ID-token login/signup |
| POST | `/auth/logout` | Session | Bumps `tokenVersion`, invalidating all sessions |
| GET | `/auth/me` | Session | Current user profile |
| POST | `/auth/refresh` | Session | Re-issue a fresh token |
| POST | `/auth/api-key/regenerate` | Session | Issue a new legacy-API key (shown once) |
| POST | `/auth/forgot-password` | Public | Request a reset email |
| POST | `/auth/reset-password` | Public | Consume a reset token |
| POST | `/auth/verify-email` | Public | Consume a verification token |
| POST | `/auth/2fa/setup` | Session | Generate a TOTP secret + QR URL |
| POST | `/auth/2fa/enable` | Session | Confirm &amp; turn on 2FA |
| POST | `/auth/2fa/disable` | Session | Turn off 2FA (requires password) |
| POST | `/auth/delete-account` | Session | Soft-delete the account (requires password) |

Full auth mechanics: `authentication.md`.

### Rentals (`/rentals`) — all Session

| Method | Path | Body / Query | Purpose |
|---|---|---|---|
| POST | `/rentals` | `{ serviceCode, areaCode?, carrier?, maxPriceCents? }` | Rent a number |
| GET | `/rentals` | — | This user's rentals (all, not paginated) |
| GET | `/rentals/history` | `?page&limit&search` | Paginated rental history |
| POST | `/rentals/:id/cancel` | — | Cancel a `WAITING` rental |

### Wallet (`/wallet`)

| Method | Path | Auth | Body / Query | Purpose |
|---|---|---|---|---|
| GET | `/wallet` | Session | — | Balance + last 20 transactions + `totalDepositedCents`/`totalSpentCents`/`transactionCounts` (real aggregates, not just the 20 shown) |
| GET | `/wallet/transactions` | Session | `?page&limit&search&tab` | Paginated ledger; `tab` = `deposits`\|`rentals`\|`refunds`\|`referrals` |
| POST | `/wallet/deposit` | Session | `{ amountCents, payCurrency? }` (`payCurrency`: `usdttrc20`\|`btc`, min $5) | Start a crypto deposit |
| POST | `/wallet/deposit/webhook` | Webhook | raw body, `x-nowpayments-sig` header | Gateway payment confirmation |
| POST | `/wallet/transfer` | Session | `{ toEmail, amountCents }` | Peer-to-peer balance transfer |

### Services / Content (Public reads)

| Method | Path | Purpose |
|---|---|---|
| GET | `/services` | Active service catalog with live pricing |
| GET | `/banner` | The current announcement banner (if enabled) |
| GET | `/blog` | Published blog post list |
| GET | `/blog/:slug` | One published post |
| GET | `/faq` | Active FAQ items |
| GET | `/features` | Active feature cards |
| GET | `/pages/:slug` | One static page's content |
| POST | `/suggestions` | Public "suggest a service" submission |
| GET | `/health` | Basic liveness check |

### Admin — Overview / Users / Payments / Referrals / Audit Log

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/admin/overview` | Staff+ | Dashboard stat cards (users, active rentals, today's revenue, primary provider health) |
| GET | `/admin/users` | Staff+ | Paginated user list, `?page&limit&search` |
| GET | `/admin/users/export` | Staff+ | CSV export |
| PATCH | `/admin/users/:id` | **Admin** | Balance adjust / ban / rental-limit override / role grant |
| GET | `/admin/payments` | Staff+ | Paginated transaction list |
| GET | `/admin/payments/export` | Staff+ | CSV export |
| POST | `/admin/payments/rentals/:rentalId/refund` | **Admin** | Issue a manual refund |
| GET | `/admin/referrals` | Staff+ | Referral relationships + earnings |
| GET | `/admin/audit-log` | Staff+ | Sensitive-action history |

### Admin — Catalog (Services / Providers / Suggestions)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET / POST | `/admin/services` | Admin | List / create a service |
| PATCH | `/admin/services/:id` | Admin | Edit price/active/provider mapping |
| GET | `/admin/providers` | Admin | List provider accounts |
| PATCH | `/admin/providers/:id` | Admin | Toggle active, change priority |
| GET | `/admin/suggestions` | Admin | Public suggestions queue |
| PATCH | `/admin/suggestions/:id` | Admin | Approve/reject |

### Admin — CMS (Blog / FAQ / Features / Pages / Banner)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET / POST | `/admin/blog` | Admin | List / create a post (slug auto-generated, `isPublished: true` by default) |
| PATCH / DELETE | `/admin/blog/:id` | Admin | Edit (incl. publish toggle) / delete |
| GET / POST | `/admin/cms/faq` | Admin | List / create an FAQ item |
| PATCH / DELETE | `/admin/cms/faq/:id` | Admin | Edit / delete |
| GET / POST | `/admin/cms/features` | Admin | List / create a feature card |
| PATCH / DELETE | `/admin/cms/features/:id` | Admin | Edit / delete |
| GET | `/admin/cms/pages` | Admin | List static pages |
| PUT | `/admin/cms/pages/:slug` | Admin | Update a static page's content |
| GET | `/admin/cms/banner` | Admin | Current banner state |
| PUT | `/admin/cms/banner` | Admin | Update the site-wide banner |

### Admin — Settings

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/admin/settings` | Admin | Site settings + admin list |
| PUT | `/admin/settings/general` | Admin | Site name / support email |
| POST | `/admin/settings/admins` | Admin | Grant admin |
| DELETE | `/admin/settings/admins/:id` | Admin | Revoke admin |

### Legacy API (`GET /stubs/handler_api.php`) — API key only

One endpoint, dispatched by `?action=`:

| `action` | Params | Response |
|---|---|---|
| `getBalance` | — | `ACCESS_BALANCE:<dollars>` |
| `getNumber` | `service`, `areas?`, `carriers?`, `max_price?` | `ACCESS_NUMBER:<id>:<phone>` or an error code |
| `getStatus` | `id` | `STATUS_OK:<code>` \| `STATUS_WAIT_CODE` \| `STATUS_CANCEL` \| `BAD_ID` |
| `setStatus` | `id`, `status` (`8`=cancel, `6`=finish) | `ACCESS_CANCEL` \| `ACCESS_ACTIVATION` \| `ACCESS_READY` \| `BAD_STATUS` |
| `getPrices` | — | JSON string, `{ "<serviceCode>": "<price>" }` |
| *(anything else)* | — | `BAD_ACTION` |

**Not implemented on this surface:** `getExtraActivation`, `getPricesVerification`, `api/ltrs`, `setAutoRenew`, `transfer`, `info` — no code exists for these actions even though they follow the same convention family.

Full request/response detail and edge cases for the highest-risk endpoints (rentals, wallet) are in `../02-business/features.md`.

## API Error Handling

### Core REST API — Standard NestJS Error Shape

```json
{
  "statusCode": 400,
  "message": "Validation failed" ,
  "error": "Bad Request"
}
```
For `class-validator` failures, `message` is an array of human-readable constraint violations instead of a single string.

### HTTP Status Codes Used

| Code | Meaning | Example trigger |
|---|---|---|
| 200 / 201 | Success | Normal responses; 201 on resource creation (signup, rental, deposit) |
| 400 | Bad Request | DTO validation failure, an unrecognized body field (`forbidNonWhitelisted`), a business-rule rejection thrown as `BadRequestException` (`NOT_ENOUGH_BALANCE`, `TRANSFERS_DISABLED`, etc.) |
| 401 | Unauthorized | Missing/invalid/expired session or API key, wrong password, `TWO_FACTOR_REQUIRED`, invalid webhook signature |
| 403 | Forbidden | Valid session, insufficient role (`RolesGuard`) |
| 404 | Not Found | Unknown route, or a resource lookup that explicitly throws `NotFoundException` (e.g. transfer recipient not found) |
| 429 | Too Many Requests | Global rate limit exceeded (120 req/min/IP via `ThrottlerModule`) |
| 500 | Internal Server Error | Unhandled exception (e.g. a payment-gateway call failing without real credentials configured) |

### Business-Rule Error Codes (thrown as `BadRequestException` messages)

| Code | Meaning |
|---|---|
| `NOT_ENOUGH_BALANCE` | Insufficient balance for the requested action |
| `BAD_SERVICE` | Unknown or inactive service code |
| `MAX_PRICE_EXCEEDED` | Live retail price exceeds the caller's stated `maxPriceCents` |
| `TOO_MANY_ACTIVE_RENTALS` | Account is at its `rentalLimit` |
| `TRANSFERS_DISABLED` | Sender has not enabled wallet transfers |
| `CANNOT_TRANSFER_TO_SELF` | Sender email equals recipient email |
| `TWO_FACTOR_REQUIRED` | Login needs a TOTP code |

An internal system failure (e.g. the provider or payment gateway being unreachable) is never surfaced to a caller as a raw stack trace or provider-specific message — it is either caught and translated into one of the codes above, or (on the legacy API) mapped to a generic sms-activate-style error string. See `LegacyApiController.mapRentalError` for that mapping.

### Legacy API Error Format

Plain-text, not JSON — a bare status word: `BAD_ACTION`, `BAD_SERVICE`, `BAD_ID`, `BAD_STATUS`, `BAD_KEY` (invalid/missing API key), `BANNED`, `NO_BALANCE`, `MAX_PRICE_EXCEEDED`, `TOO_MANY_ACTIVE_RENTALS`, `NO_NUMBERS` (a catch-all for an unmapped provider failure).

### CORS / Cross-Origin Rejection

```json
{ "message": "Cross-site request blocked" }
```
Returned with `403` by the **frontend's own** middleware (`proxy.ts`) for any non-`GET`/`HEAD`/`OPTIONS` request to its `/api/*` routes whose `Origin`/`Referer` doesn't match the app's own origin — a CSRF defense layered on top of the backend's own CORS allowlist, not a backend response.

### What's Explicitly Not Documented Here

- Database-level constraint-violation errors (e.g. a unique-index conflict surfacing as a raw Prisma error) are not uniformly mapped to a friendly code in every module — **Requires confirmation**/hardening pass before relying on every such case producing a clean error to the end user.

## Webhook Documentation

### Inbound: NOWPayments Deposit Confirmation (Implemented)

The only real webhook in the system — the platform *receiving* a webhook from its payment gateway. (Outbound webhooks *to* end users are a separate, unimplemented feature — see below.)

| | |
|---|---|
| Provider | NOWPayments |
| Endpoint | `POST /wallet/deposit/webhook` |
| Trigger | A crypto payment's status changes (in particular, reaches `finished`) |
| Auth | HMAC-SHA512 signature over the **raw** request body, header `x-nowpayments-sig` |

**Signature verification:** `main.ts` boots Nest with `rawBody: true` specifically so the exact bytes NOWPayments sent are available (`req.rawBody`) — verifying against a re-serialized/re-parsed body would produce a different signature and always fail. The handler computes an HMAC-SHA512 over the raw body (with the gateway's own key-sorting convention) using `NOWPAYMENTS_IPN_SECRET`, and rejects with `401` if it doesn't match or the header is missing.

**Idempotency:** The webhook can arrive more than once for the same payment (normal gateway retry behavior). `WalletService.handleDepositWebhook` checks the matching `PendingDeposit.status` first — if it's already `FINISHED`, the webhook is a no-op rather than crediting the balance again.

**Payload handling:** Only trusted, signature-verified payloads reach the balance-crediting code path. An unknown `gatewayPaymentId` (no matching `PendingDeposit`) is silently ignored rather than erroring, since gateways retry and an unknown id is not actionable.

**Failure handling:** A non-`finished` status (e.g. `waiting`, `confirming`, `failed`, `expired`) updates the `PendingDeposit.status` field without crediting anything.

**Retry:** Retry behavior is entirely the gateway's responsibility — this endpoint has no outbound retry logic of its own (it's a receiver, not a sender).

### Outbound Webhooks (User-Configured) — Not Implemented

The `Webhook` table (`userId`, `url`, `secretHash`, `isActive`) exists in the schema, and the original project planning documents describe a "notify my own server when a code arrives" feature (matching the sms-activate/DaisySMS convention of an HMAC-signed POST with retry-with-backoff on non-2xx). **No delivery code exists** — nothing in the current codebase reads from the `webhooks` table or ever sends an outbound HTTP request to a user-configured URL. This is tracked as a Phase 2 item, not a bug — see `../01-overview/scope.md`.

### Push Notifications (Related, Also Not Delivering)

Not a webhook in the HTTP sense, but architecturally adjacent: `apps/mobile-bff` has a complete RabbitMQ → Firebase Cloud Messaging pipeline (`pushConsumer.ts`, `firebase.ts`) that listens for the backend's `sms.received` domain event and would push it to a registered device — but nothing ever writes a row to `push_devices`, since no mobile client exists to register one. The pipeline is real, tested code with no live traffic reaching it yet.


---

# Part 6: Frontend

## Frontend Page Inventory

### Public (`(public)`) — 19 pages, no auth required

| Page | Route | Purpose |
|---|---|---|
| Homepage | `/` | Hero, problem→solution, how-it-works, feature pillars, live popular services, developer callout, FAQ preview, final CTA |
| Pricing | `/pricing` | Live, searchable/filterable service price table |
| Features | `/features` | Detailed feature breakdown |
| API / Developers | `/api` | sms-activate-compatible + REST API reference |
| Blog | `/blog`, `/blog/[slug]` | CMS-driven post list + individual post |
| FAQ | `/faq` | Category-based accordion |
| About | `/about` | Mission/vision |
| Contact | `/contact` | Support email, contact form |
| Status | `/status` | Live health check against the core API |
| Suggest a Service | `/suggest-service` | Public suggestion form |
| Referral Program | `/referral` | Commission/cap/window explainer + CTA |
| Privacy Policy | `/privacy-policy` | Legal |
| Terms | `/terms` | Legal |
| Login | `/login` | Email+password, Google Sign-In, 2FA step |
| Signup | `/signup` | Email+password, Google Sign-In, referral code, age gate |
| Forgot Password | `/forgot-password` | Request reset email |
| Reset Password | `/reset-password` | Set new password from a token |
| Verify Email | `/verify-email` | Confirm the signup verification link |
| Not Found | `not-found.tsx` | 404 |

### Client Dashboard (`(client)`) — 6 pages, any logged-in user

| Page | Route | Purpose | Key components / API deps |
|---|---|---|---|
| Dashboard | `/dashboard` | Rent Number flow, live stat cards, activity chart, active rentals table, recent activity | `RentNumberButton`, `DashboardStats`, `ActiveRentalsTable`, `RecentActivity` → `/api/rentals`, `/api/wallet` |
| Rentals (History) | `/history` | Searchable, paginated rental history | `HistoryClient` → `/api/rentals/history` |
| Wallet | `/wallet` | Balance/Deposited/Spent cards, Add Funds modal (deposit + transfer), tabbed transaction ledger | `WalletClient` → `/api/wallet`, `/api/wallet/transactions`, `/api/wallet/deposit`, `/api/wallet/transfer` |
| Stats | `/stats` | Total rentals, success rate, spend, most-used services, activity chart | `StatsClient` → `/api/rentals` |
| Referrals | `/referrals` | Own link, program terms, earnings | `ReferralsClient` |
| Profile | `/profile` | Account info, password, 2FA setup, API key, danger zone | `TwoFactorPanel`, `ApiKeyPanel`, `DeleteAccountPanel` |

### Admin Dashboard (`(admin)`) — 15 pages, `role: admin` or `staff`

| Page | Route | Access | Purpose |
|---|---|---|---|
| Overview | `/admin` | Staff view / Admin | Stat cards, activity feed, provider health |
| Services &amp; Pricing | `/admin/services` | Admin | Service CRUD, provider mapping |
| Providers | `/admin/providers` | Admin | Priority, active toggle, health |
| Service Suggestions | `/admin/suggestions` | Admin | Approve/reject queue |
| Users | `/admin/users` | Staff view / Admin mutate | Ban, adjust balance, role grant |
| Payments | `/admin/payments` | Staff view / Admin mutate | Transaction list, manual refund |
| Referral Payouts | `/admin/referrals` | Staff view / Admin | Relationships + earnings |
| Announcement Banner | `/admin/cms` | Admin | Site-wide banner |
| FAQ | `/admin/cms/faq` | Admin | FAQ CRUD |
| Features | `/admin/cms/features` | Admin | Feature card CRUD |
| Pages | `/admin/cms/pages` | Admin | Static page content editing |
| Blog | `/admin/cms/blog` | Admin | Rich-text editor, cover image, publish toggle |
| Fraud &amp; Risk | `/admin/fraud` | Admin | **Empty — Phase 2, not built** |
| Audit Log | `/admin/audit-log` | Staff view / Admin | Sensitive-action history |
| Settings | `/admin/settings` | Admin | Site settings, admin management |

### Route Protection

Every `(client)` and `(admin)` route (and every `/api/*` route) is matched by `apps/frontend/src/proxy.ts`'s middleware `config.matcher` — see `../03-architecture/frontend-architecture.md` for the exact enforcement logic. Public routes have no matcher entry and are unguarded by design.

## Frontend Components

### Shared Primitives (`src/components/`)

| Component | Purpose |
|---|---|
| `Modal.tsx` | Generic overlay + card wrapper, optional `subtitle`/`maxWidthClassName` |
| `TablePagination.tsx` | Prev/Next + page-size selector, shared by every paginated table |
| `StatCard.tsx` | Label/value/icon/subtext card used across dashboard and admin stat rows |
| `ToggleSwitch.tsx` | On/off switch, replacing plain text-link active/disable actions |
| `Avatar.tsx` | Initials-based (or image, if `src` provided) circular avatar, deterministic color per name |
| `icons.tsx` | Hand-authored SVG icon set (no icon library dependency) |
| `RoleGuard.tsx` | Optimistic client-side role check + redirect, backstop to the middleware |
| `SiteBanner.tsx` | Renders the public announcement banner if enabled |
| `Reveal.tsx` | Scroll-reveal animation wrapper for marketing sections |
| `GoogleSignInButton.tsx` | Loads Google Identity Services, renders the Sign-In button, posts the ID token |

### Auth &amp; Account Components

`LoginForm`, `SignupForm`, `ForgotPasswordForm`, `ResetPasswordForm`, `VerifyEmailStatus`, `TwoFactorPanel` (2FA setup/enable/disable + QR display), `ApiKeyPanel` (generate/regenerate), `DeleteAccountPanel`, `LogoutButton`.

### Dashboard Components (`components/dashboard/`)

`RentNumberButton` (service search + rent modal), `DashboardStats` (4 stat cards + chart), `ActiveRentalsTable`, `RecentActivity` (shared with the wallet page as a preview list).

### Client Feature Components (top-level, area-specific)

`WalletClient`, `HistoryClient`, `StatsClient`, `ReferralsClient` — each the "client leaf" for its corresponding server `page.tsx` (see the server/client pattern in `../03-architecture/frontend-architecture.md`).

### Admin Components (`components/admin/`)

One `Admin*Client.tsx` per module (`AdminUsersClient`, `AdminServicesClient`, `AdminProvidersClient`, `AdminPaymentsClient`, `AdminReferralsClient`, `AdminSuggestionsClient`, `AdminAuditLogClient`, `AdminBlogClient`, `AdminFaqClient`, `AdminFeaturesClient`, `AdminPagesClient`, `AdminCmsClient`, `AdminSettingsClient`), plus `AdminSidebar`, `AdminTopBar`, `AdminEmptyState` (used by the still-empty Fraud &amp; Risk page), and `RichTextEditor` (Tiptap-based, used by the blog editor).

### Marketing Components (`components/marketing/`)

Landing-page-specific pieces: `HeroVisual`, `MagneticButton`, `FaqAccordion`, `CodeSnippet`, `ScrollParallax`, `SectionDivider`, plus `Logo`, `PageHeader`, `SiteHeader` used across every public page.

### Composition Pattern

Every admin `Admin*Client.tsx` follows the same established shape: search input (left) + Add button (right, for create-capable resources) + sticky-header scrollable table + bottom `TablePagination`, with mutating table actions gated behind `canMutate = role !== 'staff'` in the component itself (a UX mirror of the backend's own `@Roles('admin')` restriction, not a replacement for it).

## Frontend State Management

### Server State (Initial Load)

No client-side data-fetching library (no React Query/SWR) is used for the initial page load. Every server `page.tsx` under `(client)`/`(admin)` calls `backendFetch()` (server-side, attaches the session cookie as a Bearer token) and passes the result as props into a client component — see `../03-architecture/frontend-architecture.md`.

### Shared Client State — Zustand

Two stores under `src/stores/`:

### `walletStore`
```ts
{ balanceCents: number | null, transactions: Transaction[], hydrate(), refresh() }
```
`hydrate()` seeds the store from server-fetched `initialWallet` props (once, on mount, via `useEffect`); `refresh()` re-polls `/api/wallet`. `useWalletPolling()` is a hook every component that needs live wallet data calls — it increments a shared subscriber count and starts exactly one `setInterval` (10s) for the whole app, torn down when the last subscriber unmounts. Before this pattern existed, TopBar/dashboard-stats/recent-activity each ran an independent poll.

### `rentalsStore`
Same shape/pattern, 3-second poll interval (matching the backend's own rental-status polling cadence), used by the active-rentals table, the sidebar's active-rentals badge, and the dashboard/stats pages.

### Local Component State

Everything else — form inputs, modal open/closed, table search/pagination state, admin CRUD form fields — is plain `useState`/`useEffect` inside the owning client component. No global state library is used for this; each `Admin*Client.tsx` and `*Client.tsx` component owns its own local UI state independently.

### Client-Side Auth State

`useCurrentRole()` (`src/hooks/useCurrentRole.ts`) fetches `/api/me` once and returns the role; `null` is treated as "unknown, not yet loaded" rather than "logged out", specifically to avoid a flash of hidden admin controls while the fetch is in flight for the common admin-session case.

### Cross-Tab / Persistence

**Not implemented.** No `localStorage`/`sessionStorage` persistence of application state was found — every store re-hydrates from the server on each fresh page load. Session identity itself persists via the httpOnly cookie (browser-managed, not JS-readable), not via any client-side store.

## Frontend Data Flow

### Authenticated Read (Initial Page Load)

```
Browser requests /wallet
  → proxy.ts verifies the odosms_token cookie (edge, signature-only)
  → page.tsx (Server Component) runs
  → backendFetch('/wallet') — attaches the cookie's token as a Bearer header, server-side
  → NestJS backend re-verifies the JWT for real (JwtStrategy, live DB check)
  → JSON returned, becomes initialWallet
  → <WalletClient initialWallet={...} /> renders, fully hydrated on first paint
```

### Authenticated Read (Subsequent Client Interaction — e.g. changing a table's page/search)

```
User types in the search box / clicks a page number
  → client component calls fetch('/api/wallet/transactions?...')
  → this app's own Route Handler (apps/frontend/src/app/api/wallet/transactions/route.ts)
  → proxyToBackend() — reads the httpOnly cookie server-side again, forwards to the backend
  → backend responds, Route Handler passes it straight through
  → client component updates local state
```
The raw JWT never reaches client-side JavaScript at any point in this flow — every browser-initiated request goes to this app's own `/api/*` routes, never directly to the NestJS backend with a token attached in JS.

### Public (Unauthenticated) Data

Two patterns coexist:
- Server-rendered pages (e.g. `/pricing`, `/blog`) fetch the backend directly from the server component, no cookie needed.
- A small number of client components fetch `NEXT_PUBLIC_API_URL` directly from the browser for genuinely public data (e.g. a live service list on a form) — this is a different base URL (public-facing) from `CORE_API_URL` (Docker-internal, server-only), by design.

### Write / Mutation Flow

```
Form submit (e.g. Rent Number)
  → fetch('/api/rentals', { method: 'POST', body })
  → Route Handler forwards to the backend with the session Bearer token
  → backend validates (DTO + guards) → Service → Prisma → response
  → on success, the relevant zustand store's refresh() is called
    (so every component sharing that store updates, not just the one that submitted)
```

### CSRF Defense

Every non-`GET`/`HEAD`/`OPTIONS` request to this app's own `/api/*` routes is checked by `proxy.ts` against the request's `Origin`/`Referer` header before it's even allowed to reach the Route Handler — a request without a matching same-origin header is rejected `403` regardless of cookie validity. This exists because the httpOnly session cookie alone (`sameSite: lax`) is not a complete CSRF defense on its own for state-changing POST/PATCH/DELETE requests.

### Diagram

```mermaid
sequenceDiagram
    participant B as Browser
    participant FE as Next.js Route Handler
    participant BE as NestJS Backend
    B->>FE: fetch('/api/wallet') (cookie sent automatically)
    FE->>FE: read httpOnly cookie server-side
    FE->>BE: GET /wallet, Authorization: Bearer <token>
    BE->>BE: JwtAuthGuard verifies against live DB
    BE-->>FE: JSON
    FE-->>B: JSON (cookie/token never exposed to browser JS)
```


---

# Part 7: Security

## Security Documentation

Status legend: ✅ Implemented and verified in code · ⚠️ Partially implemented / needs hardening · ❌ Not implemented.

### Authentication

- ✅ Passwords hashed with **argon2** (`AuthService.signup`/`login`) — never stored or logged in plaintext.
- ✅ Sessions are JWTs (7-day expiry) in an **httpOnly, `sameSite: lax`** cookie — never readable by client-side JS. `secure: true` auto-enforced once `NODE_ENV=production`.
- ✅ **Session revocation** — `User.tokenVersion`, bumped on logout/password-reset, checked against the live database on every guarded backend request. Old tokens stop working immediately, not just at their 7-day natural expiry.
- ✅ **2FA (TOTP)** — implemented, `otplib`, ±30s clock tolerance, QR generated client-side so the secret only ever touches the server and the user's authenticator app.
- ✅ **Google OAuth** — ID token verified server-side (signature + audience), never trusted from the client alone.
- ⚠️ No dedicated rate limit on `/auth/login` specifically — only the global 120 req/min/IP limit, which is not tight enough to meaningfully slow a targeted credential-stuffing attempt against one account.

### Authorization

- ✅ Enforced **server-side** on every request — `JwtAuthGuard` + `RolesGuard` + `@Roles(...)`, re-checking the live database, not just the UI. See `../02-business/permissions.md` for the full matrix.
- ✅ The legacy API uses a **completely separate** guard (`ApiKeyGuard`) — the two auth mechanisms never cross-authenticate.
- ⚠️ Role is not purely a database column — `ADMIN_EMAILS` (env var) is a permanent break-glass admin fallback layered on top of `User.role`. Intentional (so a bad DB state can never fully lock out the deployment operator), but worth knowing operationally.

### Input Validation

- ✅ Every endpoint runs through a global `ValidationPipe` (`whitelist: true, forbidNonWhitelisted: true, transform: true`) — an unrecognized field is rejected outright, not silently dropped.

### Injection Protection

- ✅ All database access is through Prisma — no raw SQL string concatenation exists anywhere in the codebase, so classic SQL injection is structurally not possible in the current code.

### CORS

- ✅ `main.ts` builds its allowlist from `CORS_ORIGIN` (comma-separated). **In production, the app refuses to boot if `CORS_ORIGIN` is unset** — a missing env var fails loudly rather than silently falling back to permissive. Local dev defaults to `http://localhost:3001`.

### CSRF

- ✅ The frontend's own `/api/*` layer checks `Origin`/`Referer` against the app's own origin for every non-safe method — see `../06-frontend/data-flow.md`.

### Secure Headers

- ✅ `helmet()` applied globally on both the backend and the mobile-bff.

### Rate Limiting

- ✅ Global `ThrottlerModule` (120 req/min/IP) on every endpoint.
- ✅ Per-account concurrent-rental limit enforced before any provider call is made.
- ❌ No dedicated, tighter limit on `/auth/login`, `/auth/signup`, or `/wallet/transfer` specifically — the highest-value targets for credential stuffing, spam signups, and balance-drain attempts.

### Webhook Security

- ✅ The NOWPayments deposit webhook verifies an HMAC-SHA512 signature over the **raw** request body before trusting any payload. See `../05-api/webhooks.md`.

### Secrets Management

- ✅ `.env` is gitignored; `.env.example` ships only placeholders.
- ⚠️ `docker-compose.yml` supplies **working development defaults inline** (`dev-secret-change-me`, `odosms_dev_password`) — correct for local dev, but these must never reach production. `JWT_SECRET` explicitly throws at boot if left at its default value in production (both backend and frontend check this).
- ✅ API keys and password-reset/email-verification tokens are hashed at rest (sha256/argon2 respectively) — the raw value is shown once and never recoverable from the database afterward.

### Sensitive Data Exposure

- ✅ API responses are hand-shaped — `passwordHash`/`apiKeyHash`/`twoFactorSecret` are never returned in any endpoint's response (verified: no controller/service selects and returns these columns as-is).
- ⚠️ `Transaction.meta` (JSON, can include a transfer counterparty's email) is returned as-is to the owning user's own wallet view — acceptable since it's the user's own data, worth keeping in mind if `meta` ever grows to include something more sensitive.

### File Upload Security

**Not applicable — no file upload feature exists.** Blog cover images are stored as a URL string (`coverImageUrl`), not an uploaded file; there is no upload endpoint or storage-provider integration in the codebase.

### Action Items Before Production

1. Replace every dev-default secret (`JWT_SECRET`, DB password, `NOWPAYMENTS_API_KEY`/`IPN_SECRET`, `GOOGLE_CLIENT_ID`) with real, rotated production values.
2. Add dedicated, tighter rate limits on `/auth/login`, `/auth/signup`, `/wallet/transfer`.
3. Decide whether email verification should gate any feature (currently informational only — see `../05-api/authentication.md`).
4. ~~Confirm `.env.example`'s `POSTMARK_API_KEY` reference is stale~~ — resolved since this snapshot was written: Postmark is now actually wired up (`mail.service.ts`, checked first), with Resend as the fallback (Gmail/nodemailer removed entirely).

## Data Privacy

**This document describes what the code actually collects and stores. It is not a legal compliance statement — no GDPR/CCPA/other regulatory compliance claim is made or implied here; consult legal counsel before publishing a customer-facing privacy claim.**

### Personal Data Collected

| Data | Where stored | Why |
|---|---|---|
| Email | `users.email` | Login identity, communication |
| Password (hashed, never plaintext) | `users.passwordHash` | Authentication |
| Phone numbers rented | `rentals.phoneNumber` | The product itself — these are the platform's own rented numbers, not the user's personal number |
| Verification codes received | `sms_codes.code`, `.fullText` | The product itself |
| Balance &amp; transaction history | `transactions.*` | Financial record-keeping |
| Transfer counterparty email | `transactions.meta.toEmail`/`.fromEmail` | Shown to the transacting user in their own history |
| IP address | **Not stored.** No column or log table captures it, and no code path reads `request.ip` anywhere in the backend (verified by search). `User.newIpConfirmation` is a boolean column that exists but is never read or written by any service — a schema placeholder for an unbuilt feature, not partial functionality |
| Google account email (OAuth) | `users.email` (same column as password signup) | Login identity |
| 2FA secret | `users.twoFactorSecret` | TOTP verification |

### Why Data Is Collected

Strictly for operating the product: authenticating the account, delivering the rental/verification service, maintaining a financial ledger, and (for transfers/referrals) letting a user see who they transacted with.

### Where Data Is Stored

A single PostgreSQL database, self-hosted per the deployment target (see `../08-devops/deployment.md`) — no third-party data-processor beyond the wholesale SMS provider (which necessarily sees the rented phone number and the code sent to it) and the payment gateway (which sees deposit amounts and the crypto address used).

### Data Retention

**No automated retention/deletion policy exists in code.** Data persists indefinitely except:
- Soft-deleted accounts (`User.deletedAt`) — the row and its full history remain in the database (deliberately, for financial audit purposes), just gated out of login.
- Single-use tokens (password reset, email verification) — marked `usedAt` after consumption but not deleted.

### Data Deletion

`POST /auth/delete-account` performs a **soft delete** — it never removes the row. It sets `deletedAt` + `isBanned: true` (reusing the login gate) and bumps `tokenVersion` (kills the active session), but the account's email, rental history, and transaction ledger remain in the database permanently. **There is no hard-delete / right-to-erasure implementation.**

### Access Controls

- Every user can only read their own rentals/transactions/profile via the session-based API — no endpoint lets one user query another's private data.
- Admins can see any user's balance/rentals/ban status via the admin console; every such view/action is logged to `admin_audit_log` for accountability.

### Sensitive Information Handling

- Passwords, the TOTP secret, and API keys are never returned by any API response after their initial creation.
- The legacy API's `api_key` is a bearer credential — anyone holding it can act as that user on that surface. Its hash-only storage means a stolen database backup does not reveal usable keys.


---

# Part 8: DevOps

## Environment Variables Reference

Actual variable names, sourced from what the code reads (`process.env.*`) — cross-checked against `.env.example`. Never put real secrets in this document or in `.env.example`; use `<REDACTED>`.

### Backend (`apps/backend`)

| Variable | Required | Purpose | Example |
|---|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string | `postgresql://dicesms:<REDACTED>@postgres:5432/dicesms` |
| `RABBITMQ_URL` | Yes | Domain event broker | `amqp://guest:guest@rabbitmq:5672` |
| `REDIS_URL` | Yes | BullMQ job storage | `redis://redis:6379` |
| `JWT_SECRET` | Yes | Session signing key — **must match the frontend and mobile-bff exactly** | `<REDACTED>` (generate with `openssl rand -hex 32`) |
| `ADMIN_EMAILS` | No | Comma-separated break-glass admin bootstrap | `admin@example.com` |
| `GOOGLE_CLIENT_ID` | No | Google OAuth audience; hides the Sign-In button on the frontend if unset | `<REDACTED>.apps.googleusercontent.com` |
| `CORS_ORIGIN` | Yes in production | Comma-separated allowed frontend origins — **app refuses to boot in production without this** | `https://app.example.com` |
| `PROVIDER_MODE` | Yes | `mock` \| `live` (SMS-Man) \| `tellabot` | `mock` |
| `SMS_MAN_API_KEY` | Only if `PROVIDER_MODE=live` | Wholesale provider key | `<REDACTED>` |
| `SMS_MAN_COUNTRY_ID` | No | Numeric country code for SMS-Man | `12` |
| `TELLABOT_USER`, `TELLABOT_API_KEY` | Only if `PROVIDER_MODE=tellabot` | Secondary provider credentials | `<REDACTED>` |
| `NOWPAYMENTS_API_KEY` | For real deposits | Payment gateway key | `<REDACTED>` |
| `NOWPAYMENTS_IPN_SECRET` | For real deposits | Webhook HMAC secret | `<REDACTED>` |
| `NOWPAYMENTS_IPN_URL` | For real deposits | Public URL the gateway POSTs to — must be internet-reachable | `https://api.example.com/wallet/deposit/webhook` |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | No — falls back to logging the email | Transactional email (Resend) | `<REDACTED>` |
| `PORT` | No, default 3000 | Backend listen port | `3000` |
| `NODE_ENV` | No | Enables production-only checks (CORS, `JWT_SECRET` default rejection) | `production` |

### Frontend (`apps/frontend`)

| Variable | Required | Purpose |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | Yes | Browser-reachable backend URL (public reads) |
| `CORE_API_URL` | Yes | Server-side (Docker-internal) backend URL — different from the above by design |
| `JWT_SECRET` | Yes | Must be identical to the backend's, for `proxy.ts`'s edge verification |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | No | Same value as the backend's `GOOGLE_CLIENT_ID` |
| `NEXT_PUBLIC_SITE_URL` | No, defaults to `https://dicesms.com` | Canonical site URL used in metadata, `robots.ts`, and `sitemap.ts` |

### Mobile BFF (`apps/mobile-bff`)

| Variable | Required | Purpose |
|---|---|---|
| `CORE_API_URL` | Yes, default `http://backend:3000` | Backend it proxies to |
| `JWT_SECRET` | Yes | Same shared secret |
| `RABBITMQ_URL` | Yes | Consumes `sms.received` for push |
| `PORT` | No, default 4001 | |
| `MIN_APP_VERSION` | No, default `1.0.0` | App-version gating middleware |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | For push delivery | FCM credentials |

### Known Discrepancy

~~`.env.example` lists `POSTMARK_API_KEY` under "Email" — the actual code never references Postmark~~ — resolved since this snapshot was written: `.env.example`'s "Email" section now correctly lists `POSTMARK_SERVER_TOKEN`/`POSTMARK_FROM_EMAIL` and `RESEND_API_KEY`/`RESEND_FROM_EMAIL`, matching what `mail.service.ts` actually reads (Postmark first, Resend fallback). `.env.example` still lists `FIVESIM_API_KEY`/`GRIZZLYSMS_API_KEY` for providers that have no adapter code — these remain placeholders for an unimplemented future integration, not currently-usable variables.

## Local Development Setup

### Prerequisites

- Docker + Docker Compose (the supported/documented path — all three apps plus Postgres/RabbitMQ/Redis run in containers)
- Node.js (for running scripts outside Docker if needed) — no exact version pinned in the repo beyond the Docker images' `node:20-alpine`
- `git`

No local PostgreSQL/RabbitMQ/Redis installation is required — Docker Compose provides all three.

### Setup

```bash
# 1. Clone
git clone <repository-url>
cd odosms

# 2. Configure environment
cp .env.example .env
# edit .env — see docs/08-devops/environment.md for what each variable does

# 3. Start everything
docker compose up -d
# or: npm run docker:up

# 4. First run only — create tables and seed reference data
docker compose exec backend npx prisma migrate dev --name init
docker compose exec backend npm run db:seed
```

### What Gets Seeded

`apps/backend/prisma/seed.ts` creates a `mock` provider account (matching `MockProviderAdapter`) and six reference services (Craigslist, WhatsApp, Telegram, Facebook, PayPal, Google) mapped to it, plus a structural (inactive, no real credentials) `tellabot` provider row. This is enough to exercise the full rent → poll → receive flow locally without any real provider account.

### Running Things Individually

| Command | Effect |
|---|---|
| `docker compose up -d` | Start everything (Postgres, RabbitMQ, Redis, backend, frontend, mobile-bff) |
| `docker compose logs -f <service>` | Tail logs for one service |
| `docker compose exec backend npm run start:dev` | (Already the container's default command — `Dockerfile.dev` runs `nest start --watch`) |
| `docker compose exec backend npm run db:studio` | Prisma Studio — a GUI over the database |
| `docker compose exec backend npm test` | Run the backend Jest suite |
| `docker compose restart backend` | Restart after a dependency change or to pick up an env var edit |

### Access Points

| Service | URL |
|---|---|
| Frontend (public site / dashboard / admin) | http://localhost:3001 |
| Backend API | http://localhost:3000 |
| Backend Swagger docs | http://localhost:3000/docs |
| Backend health check | http://localhost:3000/health |
| Mobile BFF | http://localhost:4001 |
| RabbitMQ management UI | http://localhost:15672 (`guest`/`guest`) |
| Postgres (host-mapped) | `localhost:5434` (mapped off the default 5432 to avoid clashing with a native install) |
| Redis (host-mapped) | `localhost:6380` |

### Running Tests

```bash
docker compose exec backend npm test        # unit tests (4 spec files today)
docker compose exec backend npm run test:cov  # with coverage
docker compose exec backend npm run test:e2e  # configured, but no e2e spec files exist yet
```
No test command exists for the frontend or mobile-bff — **Not found in repository** (no test files, no test script in either `package.json`).

### Common Gotchas

- **Turbopack cold-compile latency:** the frontend dev server can take 30–60 seconds to compile a route on its first hit after a restart — this is expected, not a hang.
- **`.next` cache corruption:** if the dev server behaves erratically after many hot-reloads, `docker compose exec frontend rm -rf .next && docker compose restart frontend` resolves it.
- **musl/glibc Prisma engine mismatch:** the Prisma schema's `binaryTargets` explicitly includes `linux-musl-openssl-3.0.x` for this reason — don't remove it, the Alpine-based dev container needs it.

## Docker Documentation

### Services (`docker-compose.yml`)

| Service | Image / Build | Port(s) | Depends on |
|---|---|---|---|
| `postgres` | `postgres:16-alpine` | `5434:5432` (host:container) | — |
| `rabbitmq` | `rabbitmq:3.13-management-alpine` | `5672` (AMQP), `15672` (management UI) | — |
| `redis` | `redis:7-alpine` | `6380:6379` | — |
| `backend` | `apps/backend/Dockerfile.dev` | `3000:3000` | postgres, rabbitmq, redis (all healthy) |
| `mobile-bff` | `apps/mobile-bff/Dockerfile.dev` | `4001:4001` | backend (started), rabbitmq (healthy) |
| `frontend` | `apps/frontend/Dockerfile.dev` | `3001:3001` | backend |

Host-side ports for Postgres/Redis are deliberately shifted (5434, 6380) to avoid colliding with a native install or another project's containers on the same machine — inter-container traffic still uses the standard ports (`postgres:5432`, `redis:6379`) over the Docker network regardless.

### Health Checks

Postgres, RabbitMQ, and Redis each have a `healthcheck` (`pg_isready`, `rabbitmq-diagnostics ping`, `redis-cli ping`); `backend` and `mobile-bff` use `depends_on: condition: service_healthy` against them, so the app containers wait for real readiness, not just container start.

### Volumes

| Volume | Purpose |
|---|---|
| `postgres_data`, `rabbitmq_data`, `redis_data` | Persisted state across restarts |
| `backend_node_modules`, `mobile_bff_node_modules`, `frontend_node_modules` | Named volumes for `node_modules` — keeps the host bind-mount from shadowing the container's own installed dependencies |

Source code for each app is bind-mounted (`./apps/backend:/app/apps/backend`, etc.) in dev — live-editing on the host is reflected in the running container immediately.

### Dockerfiles

Each app has two: `Dockerfile.dev` (used by `docker-compose.yml`, bind-mounted source, hot-reload) and `Dockerfile` (multi-stage production build, not used by the default `docker compose up`).

### `apps/backend/Dockerfile` (production)

1. **Builder stage:** installs the `@odosms/backend` workspace, runs `prisma generate` and `nest build`.
2. **Runner stage:** production-only `npm install --omit=dev`, copies the built `dist/`, `prisma/`, and the generated Prisma client from the builder.
3. **Startup command:** `npx prisma migrate deploy && node dist/src/main` — migrations run automatically on every container start (safe/no-op if the schema is already current).
4. Installs `openssl` explicitly (Alpine ships without it) — required for Prisma's engine-detection to pick the correct musl-OpenSSL-3.0 binary; without it, Prisma silently falls back to an incompatible build and fails at runtime.

### `apps/frontend/Dockerfile` (production)

1. **Builder stage:** installs the workspace, builds with `NEXT_PUBLIC_API_URL` passed as a **build arg** (not just a runtime env var) — Next.js inlines `NEXT_PUBLIC_*` variables into the client bundle at build time, so this must be known before `next build` runs.
2. **Runner stage:** copies Next.js's `standalone` output (`output: 'standalone'` in `next.config.ts`), which re-creates the monorepo's `apps/frontend` nesting intentionally (via `outputFileTracingRoot`).

### `apps/mobile-bff/Dockerfile` (production)

**Requires confirmation** — not read in this documentation pass; follows the same general workspace-install pattern as the other two apps.

### Common Commands

```bash
docker compose up -d              # start everything, detached
docker compose down                # stop and remove containers (volumes persist)
docker compose logs -f backend     # tail one service's logs
docker compose restart frontend    # restart one service
docker compose build               # rebuild images (needed after a Dockerfile/dependency change)
docker compose exec backend sh     # shell into a running container
```

## Deployment Documentation

### Current Status

**The platform is not yet deployed to a production domain.** All verification to date has happened in a local Docker Compose environment. This document describes what the codebase is built to support, not a confirmed live deployment.

### What the Code Supports

- **Containerized deployment** — production `Dockerfile`s exist for all three apps (see `docker.md`), suitable for any container host (a plain Docker host, Coolify, a Kubernetes cluster, etc.). **No specific hosting platform's configuration (e.g. a Coolify app definition, an ECS task definition, a Vercel project) was found in the repository** — the choice of platform is an infrastructure decision made outside this codebase.
- **Database migrations** — `npx prisma migrate deploy` (not `migrate dev`) is baked into the backend's production container startup command, applying pending migrations automatically and safely (no-op if already current) on every boot.

### Deployment Checklist (derived from the codebase's own guardrails)

1. **Secrets** — every dev-default value (`JWT_SECRET`, DB password, `NOWPAYMENTS_*`, `GOOGLE_CLIENT_ID`) must be replaced with real, rotated production values, sourced from a real secret manager, not committed anywhere. The backend **refuses to boot** in `NODE_ENV=production` if `CORS_ORIGIN` is unset, or if `JWT_SECRET` is left at its known dev-default — these are hard-coded safety checks in `main.ts`/`auth.ts`, not just documentation reminders.
2. **Database** — provision PostgreSQL reachable only from the application's own network (not publicly exposed); take a backup immediately before the first `migrate deploy` run against real data.
3. **Domain &amp; TLS** — a reverse proxy terminating TLS in front of both the frontend (port 3001) and backend (port 3000) containers; `NEXT_PUBLIC_API_URL` (browser-facing) and `CORE_API_URL` (server-to-server) must resolve correctly for the chosen topology — these are deliberately different values.
4. **NOWPayments** — `NOWPAYMENTS_IPN_URL` must be a real, internet-reachable HTTPS URL (never `localhost`) for deposit webhooks to arrive.
5. **Smoke test after deploy** — signup → login → rent a number against a real (or seeded) service → confirm `RECEIVED` and a balance debit; confirm a deposit request returns a real pay address; confirm `/admin` is reachable only by an `ADMIN_EMAILS`/`role: admin` account.

### Environment-Specific Configuration

`NEXT_PUBLIC_API_URL` and `CORE_API_URL` are intentionally different — the former must be reachable from a user's **browser** (a public domain), the latter is used **server-side only** (can be an internal Docker-network hostname or a private URL). Getting these swapped is a common misconfiguration to check first if the deployed frontend can't reach its backend.

### Rollback

**Not automated.** No blue/green or automated rollback mechanism was found. A rollback in practice means redeploying the previous container image tag and, if a migration needs reversing, restoring the pre-migration database backup (see `backup-recovery.md`) — there is no down-migration tooling.

### Not Found in Repository

- Infrastructure-as-code (Terraform, Pulumi, CloudFormation, etc.)
- A specific hosting platform's config file
- A production `.env` or secret-manager integration (correctly excluded — see `environment.md`)

## CI/CD

### Current Status: Not Implemented

No `.github/workflows/` directory, no other CI configuration file (`.gitlab-ci.yml`, `Jenkinsfile`, `.circleci/`, etc.) exists anywhere in the repository. Tests, linting, and builds are run manually today.

### Git Workflow (What Exists)

- Branches are organized **per work area**, not per app: `client-dashboard/<name>`, `admin-dashboard/<name>`, `website/<name>`, `backend/<name>`, `infra/<name>`, `mobile-bff/<name>`, `dev`, `main` were observed in the repository's branch list. All of them target the same single `apps/frontend`/`apps/backend` — the naming reflects area of work, not a separate deployable.
- The established working convention (per this project's own practice, not a tooling-enforced rule): work happens on a named branch, never directly on `main`; `main` is only updated by an explicit merge once changes are verified.

### What a CI Pipeline Would Run (Recommended, Not Built)

Given what already exists and passes manually:

```yaml
# Illustrative only — no such file exists in the repository today.
on: [pull_request]
jobs:
  backend:
    steps:
      - run: npm install --workspace=@odosms/backend
      - run: npx tsc --noEmit          # typecheck
      - run: npm run lint
      - run: npm test                   # 4 spec files today
  frontend:
    steps:
      - run: npm install --workspace=@odosms/frontend
      - run: npx tsc --noEmit
      - run: npm run lint
      - run: npm run build              # next build as a build-correctness check
```

### Deployment Promotion

**Not implemented.** No environment-promotion pipeline (dev → staging → production) exists in tooling; any promotion today is manual (merge to `main`, then a manual deploy step — see `deployment.md`).

### Recommendation

Given the backend already has a configured Jest suite and both apps have working `lint`/`build` scripts, the highest-leverage first CI addition is a pull-request-triggered workflow running exactly the four backend steps above plus the frontend build/typecheck — this would catch regressions before merge without requiring any new tooling to be built, only wired up.

## Backup &amp; Disaster Recovery

### Current Status: Not Implemented

No automated backup pipeline, backup script, or backup-related configuration exists anywhere in the repository. This section states that plainly rather than describing a hypothetical process as if it exists.

- **Database backup:** Not implemented. `docker-compose.yml`'s `postgres_data` is a Docker named volume, which persists across container restarts but is not itself a backup (it lives on the same host, with no offsite/point-in-time copy).
- **File backup:** No file-storage feature exists in the product (no user uploads — see `../07-security/security.md#file-upload-security`), so there is nothing beyond the database to back up today.
- **Backup frequency, storage location, retention:** Not applicable — none configured.
- **Restore procedure:** Not documented or tested, because no backup exists to restore from.
- **RPO / RTO:** Not defined.

### What This Means Operationally

As of this writing, **a lost or corrupted production database has no recovery path other than whatever ad hoc snapshot the hosting platform itself might provide** (e.g. a managed Postgres provider's own automatic backups, if one is used — this is an infrastructure choice outside this codebase, not something the application configures).

### Recommendation Before Handling Real User Funds

Since this platform holds real financial balances (`users.balanceCents`) and an append-only transaction ledger, a backup/recovery plan is a **blocking** item before production use with real money, not an optional hardening step:

1. Automated daily `pg_dump` (or the managed database provider's equivalent), stored somewhere other than the same host as the database.
2. A tested restore procedure, run at least once against a non-production database, before relying on it.
3. A backup taken immediately before every `prisma migrate deploy` run against production, specifically to recover from a migration that goes wrong mid-way (see `../04-database/migrations.md`).
4. Defined RPO/RTO targets, agreed with the business — not present anywhere in the current documentation or code.

This entire section should be rewritten once a real backup solution is chosen and implemented — do not treat the recommendation above as a description of a system that already exists.


---

# Part 9: Testing

## Testing Documentation

### Current State (Honest Baseline)

**36 automated tests, across 4 spec files, all in the backend.** No frontend or mobile-bff test files exist. This is real, verified, passing coverage — not a claim of comprehensive testing.

```
docs/09-testing $ docker compose exec backend npm test
Test Suites: 4 passed, 4 total
Tests:       36 passed, 36 total
```

### Test Location &amp; How to Run

| Type | Tool | Location | Command |
|---|---|---|---|
| Unit tests | Jest | `apps/backend/src/**/*.spec.ts` | `docker compose exec backend npm test` |
| Coverage report | Jest | same | `docker compose exec backend npm run test:cov` |
| E2E | Jest (configured, unused) | `apps/backend/test/jest-e2e.json` | `docker compose exec backend npm run test:e2e` — **no e2e spec files exist yet** |
| Frontend component tests | — | — | **Not implemented** — no testing library configured |
| Mobile-bff tests | — | — | **Not implemented** |

### What's Actually Covered

### `RentalsService` (11 tests) — the "no code, no charge" guarantee

- Rejects: unknown service code, inactive service, price above the caller's `maxPriceCents`, insufficient balance, at the concurrent-rental limit, no active provider mapped to the service.
- **Provider failover:** falls over to the next active provider when the first errors; rejects only when *every* active provider fails.
- **The core guarantee itself:** creates the rental at the service's price and schedules the first poll **without charging up front**.
- Cancel: rejects a rental that isn't the caller's; refuses to cancel one that already resolved; cancels a `WAITING` rental at the specific provider that actually fulfilled it, with no charge.

### `WalletService` (11 tests) — the money-handling core

- `getWallet`: returns balance, the 20 most recent transactions, and the real aggregate totals/counts (not just a count of the 20 shown).
- `transfer`: blocks when `transfersEnabled` is false; blocks self-transfer (case-insensitive email match); blocks on insufficient balance; 404s an unknown recipient; **atomically** debits sender and credits recipient on success.
- `handleDepositWebhook`: rejects an invalid signature *before touching the database*; silently ignores a webhook for an unrecognized payment id; **does not re-credit an already-`FINISHED` deposit (idempotency)**; only updates pending status for a non-finished gateway status; credits balance + ledgers a `DEPOSIT` transaction + marks the deposit `FINISHED` on real success.

### `TellabotAdapter` (10 tests) — one provider adapter, in isolation

Balance conversion, number assignment, status-code mapping (`Reserved`→waiting, `Completed`→fetch the code via `read_sms`, `Rejected`/`Timed Out`/unknown-id→cancelled), and that a provider-side cancel failure doesn't throw.

### `NormalizeEmail` decorator (3 tests)

Lowercases/trims an email before validation runs; still rejects a genuinely malformed email after normalization; passes non-string input through untouched (leaves rejection to the validator, not this decorator).

### What's Not Covered (Real Gaps)

- `AuthService` — password hashing/verification, JWT issuance, 2FA enable/verify, the `ADMIN_EMAILS` role-bootstrap path, API key hashing/lookup: **no tests**.
- `AdminUsersService`/`AdminServicesService` and every other admin service: **no tests** — balance adjustments and pricing changes are admin-trusted but untested.
- `ApiKeyGuard`/`JwtAuthGuard`/`RolesGuard`: **no tests** in isolation (their behavior is only implicitly exercised through the tested services above, not directly).
- `MockProviderAdapter`, `SmsManAdapter`: **no dedicated spec file** (unlike `TellabotAdapter`).
- Every frontend component, hook, and page: **no tests**.
- End-to-end (full HTTP → database round trip): **no integration tests exist** — the configured `test:e2e` script has nothing to run.

### Test Environment

Existing tests mock Prisma/gateway/provider dependencies directly (no real test database is spun up) — they are true unit tests of business logic, not integration tests. A real integration-test database (separate from dev, e.g. `dicesms_test`) is **not currently configured**.

### Recommended Priority for New Tests

1. `AuthService` — the highest-risk untested module (password/JWT/2FA/role-bootstrap logic).
2. `AdminUsersService.adjust` / `AdminPaymentsService.refundRental` — real-money admin mutations with an audit-log side effect, currently unverified by any test.
3. A first end-to-end smoke test (signup → rent → wallet) once a test database is wired up.

## QA Test Plan

A manual test matrix for the features that actually exist. Items marked ✅ have automated coverage (see `testing.md`); everything else needs manual verification before each release, since no CI runs any of this automatically today.

### Authentication

| Scenario | Automated? |
|---|---|
| Signup with a new email → session issued | Manual |
| Login with correct / incorrect password | Manual |
| Login on a 2FA-enabled account, with / without a valid code | Manual |
| Google Sign-In, new account vs. existing account | Manual |
| Logout invalidates the session immediately (test with two tabs) | Manual |
| Password reset flow end-to-end | Manual |
| A banned account cannot log in | Manual |
| A stale (pre-logout) token is rejected by the API but may still pass the frontend edge check | Manual — this is a **known, expected** behavior, not a bug (see `../05-api/authentication.md`) |

### Authorization / RBAC

| Scenario | Automated? |
|---|---|
| A `user` role cannot reach any `/admin/*` page or API | Manual |
| A `staff` role can view Users/Payments/Referrals/Audit-Log/Overview but cannot mutate | Manual |
| An `admin` role can mutate everything | Manual |
| `ADMIN_EMAILS` break-glass fallback grants admin even with `role: user` in the DB | Manual |

### Rentals (core business flow)

| Scenario | Automated? |
|---|---|
| Rent a number, receive a code within the window → charged | ✅ (creation logic) |
| Rent a number, no code within the window → expires, not charged | Manual (the polling/expiry timing itself is not unit-tested) |
| Provider failover on first-provider error | ✅ |
| Reject at the concurrency limit | ✅ |
| Reject above `maxPriceCents` | ✅ |
| Cancel a `WAITING` rental | ✅ |
| Cancel a resolved rental is refused | ✅ |

### Wallet

| Scenario | Automated? |
|---|---|
| Deposit request returns a valid pay address for both USDT and BTC | Manual |
| A valid signed webhook credits the balance | ✅ |
| A replayed webhook does not double-credit | ✅ |
| An invalid-signature webhook is rejected | ✅ |
| Transfer: self-transfer blocked, disabled-by-default blocked, insufficient balance blocked | ✅ |
| Transfer: successful atomic debit/credit | ✅ |

### Admin CRUD

| Scenario | Automated? |
|---|---|
| Create/edit/delete a service, FAQ item, feature, blog post | Manual |
| Ban/unban a user, adjust balance, grant role | Manual |
| Toggle a provider active/inactive and confirm routing respects it | Manual |
| Issue a manual refund, confirm `Rental.refundedAt` blocks a second refund | Manual |
| CSV export (users, payments) downloads a valid file | Manual |

### Search / Filtering / Pagination

| Scenario | Automated? |
|---|---|
| Every admin list's search box filters correctly | Manual |
| Page-size selector changes result count and resets to page 1 | Manual |

### Error Handling

| Scenario | Automated? |
|---|---|
| Every documented business-rule error code actually surfaces the right message | Partially (rentals/wallet ✅, others manual) |
| An unrecognized JSON field is rejected, not silently dropped | Manual (relies on the global `ValidationPipe` config, not covered by a dedicated test) |

### Security (manual verification, no automated scan configured)

| Scenario | Automated? |
|---|---|
| CORS rejects an unlisted origin | Manual |
| Rate limit triggers past 120 req/min/IP | Manual |
| A file/field not in a DTO is rejected | Manual |

### Explicitly Not Applicable

- Mobile app QA — no client app exists to test.
- Payment card flows — not built.
- Long-term rental / auto-renew — not built.

### Recommendation

This matrix is the natural source for a future Playwright end-to-end suite — the "Manual" rows above map almost directly to candidate test names once browser-level E2E testing is set up (**not currently configured** — see `testing.md`).


---

# Part 10: Guides

## Administrator Guide

### Logging In

Go to `/login` and sign in with an account that has `role: admin` (or `role: staff` for read-only access), or an email listed in the `ADMIN_EMAILS` environment variable. You'll land on `/admin` — everyone else is redirected away from this area automatically.

### Dashboard (`/admin`)

The Overview page shows total users, currently active rentals, today's revenue, and the primary provider's live balance/health — a live snapshot, refreshed on load.

### Managing Services &amp; Pricing (`/admin/services`)

Add a service with a name, code, and retail price, then map it to a provider account with that provider's wholesale cost. The retail price is what users pay; the wholesale cost is only used internally to show your margin — it is never shown to a user.

### Managing Users (`/admin/users`)

Search/paginate the user list. Click into an action to:
- **Adjust balance** — enter a positive or negative amount; this both credits/debits the user's wallet and writes an audit-log entry.
- **Ban / unban** — a banned user cannot log in or use the API.
- **Override rental limit** — raise or lower the default 20-active-rental cap for this specific account.
- **Grant/revoke admin or staff** — only an `admin` account can do this; `staff` can view this page but not change anything on it.

### Managing Providers (`/admin/providers`)

Toggle a provider account active/inactive and set its priority (lower number = tried first). This takes effect immediately — the rental-creation flow reads live provider state, not a cached list.

### Payments (`/admin/payments`)

View every transaction across every user, filterable and exportable to CSV. To refund a rental, find it and issue a manual refund — the system prevents refunding the same rental twice.

### Content (CMS)

- **Blog** (`/admin/cms/blog`) — write in the rich-text editor (supports Notion-style Markdown shortcuts like `# `, `**bold**`, `- `). A slug is generated automatically from the title; posts publish immediately by default — use the on/off toggle in the table to take one down without deleting it.
- **FAQ / Features** (`/admin/cms/faq`, `/admin/cms/features`) — simple ordered lists with an active toggle.
- **Pages** (`/admin/cms/pages`) — edit the content of static pages like About/Terms/Privacy.
- **Announcement Banner** (`/admin/cms`) — a site-wide message shown to every visitor when enabled.

### Fraud &amp; Risk (`/admin/fraud`)

Not built yet — this page is intentionally empty (labeled "Phase 2" in the app itself). Use the Users page's ban/adjust tools for any manual intervention needed today.

### Audit Log (`/admin/audit-log`)

Every sensitive action taken by any admin — balance adjustments, bans, role grants, refunds — is recorded here with who did it, when, and why. Both admin and staff can view it.

### Settings (`/admin/settings`)

Set the site name and support email, and manage which accounts have admin access (in addition to the `ADMIN_EMAILS` environment-variable fallback, which always works regardless of what's configured here).

## User Guide

### Creating an Account

Go to **Sign Up**, enter your email and password (or use the **Sign in with Google** button), optionally enter a referral code if someone shared their link with you, and confirm you agree to the terms. You're taken straight to your dashboard — verifying your email is optional and not required to start using the service.

### Adding Funds

Go to **Wallet** and click **+ Add Funds**. Choose an amount, choose **Tether (USDT)** or **Bitcoin** as your payment method (card and PayPal are shown but not available yet), and you'll get a payment address to send to. Your balance updates automatically once the payment is confirmed on the network — you don't need to refresh or do anything else.

### Renting a Number

From your **Dashboard**, search for the service you need a number for (e.g. WhatsApp, Telegram) and click **Rent Number**. Your new rental appears in the active-rentals table with a countdown. **You are not charged yet.**

- If the verification code arrives before the countdown ends, it appears right in the table and your balance is debited for that rental's price.
- If nothing arrives before the countdown ends, the rental simply expires — **you are never charged for a number that didn't deliver a code.**

You can cancel a rental yourself at any time while it's still waiting.

### Checking Your History

**Rentals** (in the sidebar) shows your full rental history, searchable and filterable. **Stats** shows your totals — how many rentals, your success rate, total spend, and which services you use most.

### Referring Friends

Go to **Referrals** to find your personal referral link. Anyone who signs up through it and rents numbers earns you a 5% commission on their spending, for their first 40 days on the platform, up to $1,000 total per person you refer. Your earnings show up right in your wallet's transaction history.

### Securing Your Account

On your **Profile** page you can:
- Change your password.
- Turn on **two-factor authentication** — scan the QR code with an authenticator app (like Google Authenticator), then enter the 6-digit code it shows to confirm it's working.
- Generate an **API key** if you want to rent numbers programmatically from your own scripts.
- Permanently close your account under **Danger Zone** (this requires your password to confirm).

### Sending Money to Another User

Your Wallet's Add Funds modal has a **Transfer** tab for sending balance to another user by email. **This is currently not usable by anyone:** transfers require an account-level `transfersEnabled` flag that defaults to off, and — as of this writing — there is no self-service toggle or admin control anywhere in the product to turn it on. See `../11-maintenance/known-limitations.md`.

### Getting Help

The **Contact** page has a form and support email. The **FAQ** page covers the most common billing, account, and API questions.

## API Integration Guide

For developers building automation on top of DiceSMS, using the legacy sms-activate/DaisySMS-compatible API surface — the intended integration point for external scripts.

### Base URL

Your backend deployment's root, e.g. `https://api.example.com` (**Requires confirmation** of the real production URL once deployed — not yet live, see `../08-devops/deployment.md`).

### Getting an API Key

1. Sign up / log in at the dashboard.
2. Go to **Profile** → generate an API key.
3. **Copy it immediately** — it is shown in full exactly once and cannot be retrieved again (only its hash is stored). If lost, regenerate a new one (this invalidates the old one).

### Authentication

Every request includes your key as a query parameter:
```
GET /stubs/handler_api.php?action=getBalance&api_key=<your-key>
```
This is a completely separate auth mechanism from the dashboard's session cookie — your API key is never valid on the dashboard's own REST endpoints, and a dashboard session is never valid here.

### Request Format

All requests are `GET`, all parameters in the query string, `action` selecting the operation. Responses are `text/plain`, not JSON (except `getPrices`, which returns a JSON **string** inside the plain-text body — parse it as JSON on your end regardless of the declared content type, matching the sms-activate convention).

### Typical Integration Flow

```bash
# 1. Check balance
curl "https://api.example.com/stubs/handler_api.php?action=getBalance&api_key=$KEY"
# → ACCESS_BALANCE:12.50

# 2. Rent a number
curl "https://api.example.com/stubs/handler_api.php?action=getNumber&service=wa&api_key=$KEY"
# → ACCESS_NUMBER:<rental-id>:<phone-number>

# 3. Poll for the code — every 3 seconds or more
curl "https://api.example.com/stubs/handler_api.php?action=getStatus&id=<rental-id>&api_key=$KEY"
# → STATUS_WAIT_CODE   (keep polling)
# → STATUS_OK:<code>   (done)

# 4. Optional — cancel if you no longer need it (only while still waiting)
curl "https://api.example.com/stubs/handler_api.php?action=setStatus&id=<rental-id>&status=8&api_key=$KEY"
```

### Full Action Reference

See `../05-api/endpoints.md#legacy-api` for every supported `action` and its exact response format, and `../05-api/errors.md` for error codes.

### Pagination, Rate Limits

- No pagination on this surface (it's a single-resource-at-a-time integration model, matching the sms-activate convention).
- Subject to the same global rate limit as the rest of the platform: 120 requests/minute/IP.

### What's Not Available on This Surface

Requesting a second code on an already-used number (`getExtraActivation`), long-term rental management (`api/ltrs`, `setAutoRenew`), and account-info/transfer actions from the wider sms-activate convention family are **not implemented** — calling an unsupported `action` returns `BAD_ACTION`.

### Webhooks for Your Own Integration

**Not available.** The platform does not currently push events (e.g. "code received") to a URL you configure — you must poll `getStatus`. See `../05-api/webhooks.md`.

### Reselling

The API is usable for reselling (no separate reseller tier or discount program exists) — a reseller uses the same `api_key`-per-account model as any other integrator.


---

# Part 11: Maintenance

## Troubleshooting Guide

### Database Connection Failures

**Problem:** Backend fails to start, or logs Prisma connection errors.
**Cause:** `DATABASE_URL` wrong, or Postgres not yet healthy.
**Solution:** In Docker Compose, `backend` already waits on `postgres`'s healthcheck (`depends_on: condition: service_healthy`) — a connection error usually means the URL itself is wrong, not a timing race. Check `docker compose exec backend env | grep DATABASE_URL` matches the running Postgres container's actual user/password/db name.
**Verification:** `docker compose exec postgres pg_isready -U odosms` should return `accepting connections`.

### Migration Failure

**Problem:** `npx prisma migrate dev`/`deploy` errors.
**Cause:** A schema conflict, or (in production) an attempt to run `migrate dev` instead of `migrate deploy`.
**Solution:** Always use `migrate deploy` outside local dev — it never prompts and never resets data, unlike `migrate dev`. If a migration is genuinely broken, restore the pre-migration backup (see `../08-devops/backup-recovery.md` — **note: no automated backup exists yet**, so this is currently a real risk, not a documented safety net).
**Verification:** `npx prisma migrate status`.

### Login / "Stuck Loading" After a Session-Related Change

**Problem:** A user is stuck on a loading state, or protected pages half-load, after a `tokenVersion`-affecting change (logout elsewhere, password reset).
**Cause:** The frontend's edge middleware (`proxy.ts`) only checks the JWT's signature (via `jose`), not its `tokenVersion` against the database — a stale-but-signature-valid cookie passes the edge check and lets the page shell render, but every real backend API call then 401s because the backend's `JwtStrategy` does check `tokenVersion`.
**Solution:** Log out and log back in (or clear the `odosms_token` cookie) to get a fresh token.
**Verification:** `GET /auth/me` with the stale cookie returns `401`.

### CORS Errors

**Problem:** Browser console shows a CORS rejection calling the backend.
**Cause:** `CORS_ORIGIN` doesn't include the frontend's actual origin, or (in production) is unset entirely — in which case the backend refuses to boot rather than silently allowing everything.
**Solution:** Set `CORS_ORIGIN` to a comma-separated list including the exact scheme+host+port of the frontend.
**Verification:** Response headers should include `Access-Control-Allow-Origin` matching the request's `Origin`.

### Build Failure (Frontend)

**Problem:** `next build` fails referencing a stale route.
**Cause:** Next.js's generated route-type-validator file (`.next/dev/types/validator.ts`) can reference a page that was since deleted.
**Solution:** `docker compose exec frontend rm -rf .next && docker compose restart frontend`.

### Docker Issues

**Problem:** A container won't start, or dependencies seem stale after a `package.json` change.
**Solution:** `docker compose build <service>` to rebuild the image, then `docker compose up -d`. Named `*_node_modules` volumes mean a plain restart does **not** pick up a new dependency — a rebuild is required.

### Environment Variable Issues

**Problem:** A feature silently behaves as if unconfigured (e.g. Google Sign-In button doesn't render, email isn't actually sent).
**Cause:** This is often **by design**, not a bug — several features degrade gracefully when their env vars are unset: Google Sign-In hides itself without `GOOGLE_CLIENT_ID`; email falls back to logging instead of sending without `POSTMARK_SERVER_TOKEN`/`POSTMARK_FROM_EMAIL` or `RESEND_API_KEY`/`RESEND_FROM_EMAIL`; RabbitMQ-dependent events are dropped (logged, not thrown) if the broker is unreachable.
**Verification:** Check the backend's boot logs for a warning matching the feature — each of these degradations logs clearly when it happens.

### Payment (Deposit) Issues

**Problem:** A deposit never confirms.
**Cause:** Either the real crypto payment hasn't confirmed on-chain yet (expected, gateway-side), `NOWPAYMENTS_IPN_URL` isn't a real reachable HTTPS URL (webhook never arrives), or the signature check is failing (misconfigured `NOWPAYMENTS_IPN_SECRET`).
**Solution:** Check `PendingDeposit.status` in the database directly; check backend logs for a webhook-signature rejection.

### Email Not Sending

**Problem:** Password-reset/verification emails never arrive.
**Cause:** Neither `POSTMARK_SERVER_TOKEN`/`POSTMARK_FROM_EMAIL` nor `RESEND_API_KEY`/`RESEND_FROM_EMAIL` is set — the system is deliberately falling back to logging the email content instead of sending it (see `MailService`).
**Solution:** Configure a real Postmark account (verified Sender Signature/domain) or a real Resend account (verified sending domain) and its API key, or check the backend logs for the `[mail:dev-fallback]` line, which contains the full email content for local testing.

### Deployment Issues

See `../08-devops/deployment.md` — most deployment failures trace back to `NEXT_PUBLIC_API_URL` vs `CORE_API_URL` being swapped, or a dev-default secret still being in place (the backend refuses to boot in production for the `JWT_SECRET`/`CORS_ORIGIN` cases specifically, by design, to surface this loudly).

## Maintenance Guide

### Routine Tasks (Recommended — No Automated Tooling Exists for Any of These Yet)

| Task | Frequency | How (today, manually) |
|---|---|---|
| Database backup | Daily | **Not automated** — see `backup-recovery.md` |
| Dependency updates | Monthly | `npm outdated` in each workspace, then test before upgrading |
| Security updates | As released | Watch for advisories on `argon2`, `jsonwebtoken`, `next`, `prisma` in particular — all security-critical |
| Log review | Ongoing | **No centralized log aggregation exists** — `docker compose logs` only, lost on container recreation |
| Stale pending-deposit cleanup | Automatic | `PendingDepositExpiryCron` already runs on schedule — no manual action needed |
| Provider health check | Ongoing | `/admin` Overview shows the primary provider's live health status |

### Cache

**Not applicable** — no general-purpose read cache exists (Redis is used only for BullMQ job storage). Nothing to invalidate or clear.

### Queue Workers

The BullMQ-backed rental poller and the deposit-expiry cron run **inside the backend process itself** — there is no separate worker deployment to keep running independently. Restarting the `backend` container is sufficient to restart these.

### Dependency Update Notes

- Money/security-critical: `argon2`, `otplib`, `google-auth-library`, `class-validator`, `jsonwebtoken` (mobile-bff) — test the full auth flow after any upgrade.
- `prisma`/`@prisma/client` — must be upgraded together (kept at the same version currently: `^5.22.0`); re-run `npx prisma generate` after upgrading.
- `next`/`react`/`react-dom` — currently on very recent major versions (Next 16, React 19); check the framework's own migration notes before upgrading further.

### Log Access (Current State)

```bash
docker compose logs -f backend    # or frontend / mobile-bff
```
This is the only log access mechanism today — logs are ephemeral (lost when a container is recreated). See `known-limitations.md` for the recommendation to add durable log collection before production.

### Housekeeping Recommendations

1. Wire up an automated database backup before any real user data accumulates (currently the single highest-priority maintenance gap).
2. Add a CI pipeline (see `../08-devops/ci-cd.md`) so dependency/security updates can be verified automatically rather than manually.
3. Periodically audit `admin_audit_log` for unexpected admin activity — no automated alerting exists on it today.

## Technical Debt

Classified by severity, based on direct code inspection — not a general "everything could be better" list.

### Critical

| Item | Detail |
|---|---|
| **P2P transfer is unreachable in production** | `transfersEnabled` defaults to `false`, and no code path anywhere (no self-service UI, no admin control) ever sets it to `true`. The feature is fully built and tested but functionally dead. See `known-limitations.md`. |
| **No backup/disaster-recovery pipeline** | This platform holds real financial balances; there is currently no automated backup of any kind. See `../08-devops/backup-recovery.md`. |
| **No CI pipeline** | Nothing runs the existing 36-test suite automatically on a pull request — a regression can merge undetected. |

### High

| Item | Detail |
|---|---|
| **Test coverage is narrow** | Only `RentalsService`, `WalletService`, `TellabotAdapter`, and one decorator are tested. `AuthService` — password/JWT/2FA/role-bootstrap logic — has zero automated coverage despite being equally security-critical. |
| **No dedicated rate limit on auth endpoints** | `/auth/login`, `/auth/signup`, `/wallet/transfer` share only the generic 120 req/min/IP limit — not tight enough to meaningfully slow a targeted attack on one account. |
| **Documentation had drifted from the codebase** | Prior to this document set, several internal docs (`docs/srs/*`, `docs/MASTER_PLAN.md`) described referrals, 2FA, blog CMS, and the test suite as "not implemented" when they in fact were — see `../12-reference/faq.md`. This document set was written directly from the code specifically to correct that drift; keep it that way by updating docs in the same PR as the code change going forward. |

### Medium

| Item | Detail |
|---|---|
| ~~**`.env.example` references an unused service**~~ (resolved) | Was: lists `POSTMARK_API_KEY`; the actual code sent email via Gmail SMTP. Now: Postmark is actually wired up (checked first), with Resend as the fallback — Gmail/nodemailer removed entirely. |
| **No dedicated admin-index on `Rental.status` alone** | The admin overview's "all active rentals" count is a full-table scan (only `(userId, status)` is indexed) — not yet a measured problem, worth revisiting at scale. |
| **No frontend/mobile-bff tests at all** | Zero test files in either app — every regression there is caught only by manual QA. |
| **`FIVESIM_API_KEY`/`GRIZZLYSMS_API_KEY` in `.env.example` with no adapter code** | Placeholders for providers that were planned but never implemented — confusing for a new developer setting up `.env` for the first time. |

### Low

| Item | Detail |
|---|---|
| **No frontend image-optimization strategy confirmed** | Blog cover images use plain `<img>`, not `next/image`, in at least the pages checked during this documentation pass. |
| **No API versioning** | The Core REST API has no `/v1/` prefix or version header — acceptable pre-1.0, worth deciding before a public integration surface stabilizes. |

### Not Technical Debt (Intentional, Documented Design Decisions)

For completeness — these are sometimes *mistaken* for debt but are deliberate: the LTR fields existing unused in the schema (planned Phase 2, not a bug), the `webhooks`/`push-devices` empty module folders (same), and the `ADMIN_EMAILS` break-glass admin fallback existing alongside a database `role` column (an intentional safety net, not duplication to clean up).

## Known Limitations

Stated plainly, with impact and a recommended path forward for each.

### Peer-to-Peer Wallet Transfer Is Unreachable

**Limitation:** Sending balance is gated by `User.transfersEnabled` (default `false`), but no code anywhere — not a self-service toggle, not an admin control — ever sets it to `true`.
**Impact:** The Transfer tab in the wallet's Add Funds modal will always fail with `TRANSFERS_DISABLED` for every real user.
**Workaround:** None from the product UI. A database update (`UPDATE users SET "transfersEnabled" = true WHERE id = ...`) is the only way to enable it today.
**Recommended fix:** Add either a self-service toggle (on the Profile page) or an admin control (in the user-adjust flow) to set this flag — both are small additions given the backend logic is already complete and tested.

### ~~Email Delivery Requires Manual Gmail Setup, or Silently Falls Back~~ (Postmark added, Gmail replaced with Resend)

`MailService` now tries Postmark first (`POSTMARK_SERVER_TOKEN`/`POSTMARK_FROM_EMAIL`), falling back to Resend (`RESEND_API_KEY`/`RESEND_FROM_EMAIL`), then to the dev-only log line. Both still need a real account and a verified Sender Signature/domain before they actually send anything; until one of these pairs is set, the log-fallback behavior described above is unchanged.

### No Automated Backups

**Limitation:** No backup pipeline exists for a database holding real financial balances.
**Impact:** A database loss or corruption event has no recovery path today beyond whatever the hosting platform itself might provide.
**Recommended fix:** See `../08-devops/backup-recovery.md` — treat as blocking before handling real user funds.

### Long-Term Rental Not Implemented

**Limitation:** `Service.ltrDailyPriceCents` and `Rental.isLtr`/`autoRenew` exist in the schema; nothing reads or bills against them.
**Impact:** Users cannot rent a number for an extended period with a daily auto-renewing fee — only short-term rentals work.
**Recommended fix:** A billing cron reading `autoRenew`-flagged rentals daily, plus the corresponding UI — a real feature project, not a small fix.

### No Multi-Provider Failover in Practice

**Limitation:** The `ProviderRouterService` architecture supports multiple simultaneously-active providers with automatic failover, but only one provider is realistically configured active in any given environment today (dev uses `mock`; a real deployment would use `sms-man`).
**Impact:** If the single active provider goes down, rentals fail — there is no second live provider to fail over to in practice, even though the code path for it exists and is exercised in `RentalsService`'s tests.
**Recommended fix:** Configure and activate a second real provider account (`tellabot` already has adapter code) before relying on failover operationally.

### No Fraud/Risk Automation

**Limitation:** Only manual ban/adjust exists; no automated detection of multi-accounting, referral abuse, or unusual rental velocity.
**Impact:** Abuse must be caught by an admin noticing it, not by the system flagging it.
**Recommended fix:** Tracked as Phase 2 (`/admin/fraud` already exists as a page shell for this).

### No Outbound Webhooks or Push Notifications Reach Anyone

**Limitation:** Both the `Webhook` (user-configured HTTP callbacks) and `PushDevice`/FCM (mobile push) delivery paths have data models and, for push, a built pipeline — but nothing triggers either in production because no delivery code (webhooks) or client app (push) exists yet.
**Impact:** A user cannot be notified in real time except by refreshing the dashboard, which relies on client-side polling.
**Recommended fix:** Build the webhook delivery worker (Phase 2); build the mobile app to make the existing push pipeline useful.

### No CI Pipeline

**Limitation:** Nothing runs tests/lint/build automatically on a pull request.
**Impact:** A regression can be merged without anyone running the test suite.
**Recommended fix:** See `../08-devops/ci-cd.md` — low effort given the test suite already exists and passes.

### Platform Not Yet Deployed to Production

**Limitation:** All verification has happened in a local Docker environment.
**Impact:** No real-world traffic, real payment, or production infrastructure has exercised this system yet.
**Recommended fix:** Work through `../08-devops/deployment.md`'s checklist before announcing a launch.


---

# Part 12: Reference

## Glossary

### Business Terms

| Term | Meaning |
|---|---|
| Rental | A single phone-number lease created for one service, tracked from `WAITING` through a terminal status |
| No code, no charge | The core billing rule — balance is debited only when a verification code is actually received |
| Provider | A third-party wholesale supplier of phone numbers (e.g. SMS-Man) |
| Retail price | What the user is charged for a service |
| Wholesale cost | What the platform pays the provider — never shown to users |
| Referral attribution window | The 40-day period after a referred user's signup during which their spending earns their referrer a commission |
| Legacy API | The sms-activate/DaisySMS-compatible query-string API surface (`/stubs/handler_api.php`) |
| Ledger | The append-only `Transaction` table recording every balance change |
| Long-Term Rental (LTR) | A number kept indefinitely with daily auto-renewal billing — **not implemented** in the current build |
| Extra activation | Requesting a second code on an already-rented number at a reduced price — **not implemented** |
| Break-glass admin | The `ADMIN_EMAILS` env-var fallback that grants admin access independent of the database `role` column |

### Technical Terms

| Term | Meaning |
|---|---|
| DTO | Data Transfer Object — a `class-validator`-decorated class defining and validating an endpoint's expected input shape |
| Guard | A NestJS class that decides whether a request is allowed to reach its handler (`JwtAuthGuard`, `ApiKeyGuard`, `RolesGuard`) |
| Route group | A Next.js App Router folder wrapped in `(parentheses)` — organizes routes/layouts without appearing in the URL |
| Server Component / Client Component | Next.js App Router's two rendering modes — a Server Component runs only on the server (can call `backendFetch()` directly); a Client Component (`'use client'`) runs in the browser and manages interactivity |
| Edge middleware | `proxy.ts` — runs before a page renders, at the network edge, using `jose` for lightweight JWT verification (no database access) |
| Domain event | A message published to RabbitMQ representing something that happened (`sms.received`) for other services to react to asynchronously |
| BullMQ job | A scheduled or delayed unit of work backed by Redis (the rental poller, the deposit-expiry cron) |
| Tab (Wallet UI) | A filter on the transaction ledger — `all`/`deposits`/`rentals`/`refunds`/`referrals` |

### Abbreviations

| Abbreviation | Meaning |
|---|---|
| MVP | Minimum Viable Product |
| DTO | Data Transfer Object |
| RBAC | Role-Based Access Control |
| TOTP | Time-based One-Time Password (the 2FA algorithm) |
| ERD | Entity-Relationship Diagram |
| BFF | Backend-For-Frontend (`apps/mobile-bff`) |
| FCM | Firebase Cloud Messaging |
| IPN | Instant Payment Notification (NOWPayments' term for its webhook) |
| CSV | Comma-Separated Values (the admin export format) |
| RPO / RTO | Recovery Point / Time Objective (backup/DR terms — **not yet defined** for this project) |

## FAQ

### Technical

**Why are there two different API base URLs on the frontend (`NEXT_PUBLIC_API_URL` and `CORE_API_URL`)?**
`NEXT_PUBLIC_API_URL` is what the *browser* uses directly (must be a publicly reachable address); `CORE_API_URL` is used *server-side only* by Next.js Route Handlers and Server Components (can be an internal Docker-network hostname). Mixing them up is a common deployment misconfiguration — see `../11-maintenance/troubleshooting.md`.

**Why does the legacy API return plain text instead of JSON?**
Because it's deliberately compatible with the existing sms-activate/DaisySMS API convention, so scripts already written against that convention work here unmodified — see `../05-api/endpoints.md#legacy-api`.

**Why is the frontend one app instead of three (public / client / admin)?**
An earlier version of this repo did split them into three separate Next.js apps; the team decided against it for a small-team 2-week MVP timeline — one build, one deploy, shared components, with route groups providing the internal separation instead. Full rationale is in the existing `docs/ARCHITECTURE_DECISIONS.md` at the repository root (ADR-002).

**Is transferring balance between users actually usable?**
No — see `../11-maintenance/known-limitations.md`. It's fully built and tested but the flag that enables it (`transfersEnabled`) can't currently be turned on by anyone.

**Why does 2FA generate a QR code without an image ever hitting the network?**
The backend returns an `otpauthUrl` string; the `qrcode` npm package renders it into a QR image entirely in the browser — the TOTP secret is never sent anywhere except that one API response.

### Business

**Is DiceSMS profitable per-rental by design?**
Revenue is the margin between wholesale provider cost and retail price, set per-service by an admin — see `../01-overview/business-requirements.md`. No target margin percentage is defined in the codebase itself; that's a business decision made through the admin console's pricing, not something enforced in code.

**What happens if a provider goes down?**
`ProviderRouterService` is architected to fail over to the next active, priority-ordered provider automatically. In practice, only one provider is typically configured active at a time in the current deployment — see `../11-maintenance/known-limitations.md` for what that means operationally.

**Can users pay by card?**
Not yet — deposits are crypto-only (USDT TRC-20, Bitcoin) today. Card/PayPal are shown in the product as "Coming Soon."

### Documentation

**Why does this document set sometimes say a feature "is not implemented" when older project docs said otherwise?**
Several of the project's earlier planning documents (`docs/srs/*`, `docs/MASTER_PLAN.md`) predate a large amount of work that has since shipped — they describe referrals, 2FA, the blog CMS, and automated tests as unbuilt when they now exist. This document set (`docs/01-overview/` through `docs/12-reference/`) was written by inspecting the current code directly, specifically to correct that drift. If you find a further inconsistency, trust the code (and file an issue/update this doc), not the older planning files.

**Where do I find the original architecture decision records (ADRs)?**
`docs/ARCHITECTURE_DECISIONS.md` at the repository root — this document set doesn't duplicate them, only references them where relevant (see `system-architecture.md` and this FAQ).

## Changelog

No formal `CHANGELOG.md` exists at the repository root, and no tagged releases were found (`git tag` — **not found in repository**). The version numbers in each `package.json` (backend `0.0.1`, frontend `0.1.0`) have not been incremented per-change. What follows is reconstructed from real commit history for reference, not a maintained changelog going forward — **start maintaining one from here if release tracking matters to the business.**

### Development Timeline (from `git log`)

Active development across 4 calendar days, Aug 24–29, 2026, ~73 commits total, organized loosely by area (auth, rentals/wallet, admin console, frontend UI polish).

### Format Recommendation Going Forward

```markdown
## [Unreleased]

### Added
- ...

### Changed
- ...

### Fixed
- ...

### Removed
- ...

### Security
- ...
```

Adopt this (Keep a Changelog convention) starting with the next release, tagging each entry against a real git tag or release date — do not backfill invented historical entries for the pre-changelog period above.

## Future Roadmap

Based on the actual architecture and the gaps identified through direct code inspection — these are **recommendations**, not committed plans. See `../01-overview/scope.md` for what's formally in/out of scope today.

### Short-Term (fixes to already-built, currently-broken/unreachable functionality)

1. **Enable P2P transfer** — add a self-service or admin toggle for `transfersEnabled`; the backend logic is already complete and tested. (See `../11-maintenance/known-limitations.md`.)
2. ~~**Real transactional email**~~ — done since this snapshot: `MailService` now tries Postmark first, falling back to Resend then the dev-log line. Needs a real Postmark or Resend account + verified sender before it actually sends anything.
3. **Database backups** — automate before real funds accumulate. Currently the single highest-risk gap.
4. **CI pipeline** — wire the existing 36-test suite + lint + build into a pull-request check. Low effort, meaningful regression protection.
5. ~~**Fix the stale `.env.example` reference**~~ — done since this snapshot: it now lists `POSTMARK_SERVER_TOKEN`/`POSTMARK_FROM_EMAIL` and `RESEND_API_KEY`/`RESEND_FROM_EMAIL`, matching what the code actually reads.

### Medium-Term (real, scoped features)

6. **Long-Term Rental** — a billing cron for `autoRenew`-flagged rentals, plus the UI to create one. The schema is already ready for it.
7. **A second live provider, activated** — `tellabot` already has adapter code and its own unit test; enabling it for real would let the existing failover architecture actually be exercised in production, not just in a test suite.
8. **Dedicated auth-endpoint rate limiting** — tighter limits on `/auth/login`, `/auth/signup`, `/wallet/transfer` specifically, beyond the current global limit.
9. **Broader test coverage** — `AuthService`, the admin mutation services, and a first end-to-end smoke test.
10. **Card payment integration** — a real business decision (compliance/chargeback exposure), not just a technical addition — decide deliberately rather than defaulting into it.

### Long-Term (bigger scope, deferred by design)

11. **Native mobile app** — the backend-for-frontend and push pipeline are already built and would need almost no backend change to support a real React Native client.
12. **Outbound webhook delivery** — for users who want to be notified of a received code without polling; the `Webhook` data model already exists.
13. **Automated fraud/risk detection** — pattern-based flags (multi-accounting, referral abuse, unusual rental velocity) layered on top of existing `Rental`/`Transaction`/`User` data — the admin page shell (`/admin/fraud`) already exists to receive this.
14. **Multi-provider live failover as standard operating practice**, not just an available architecture.
15. **Formal KPI/success-metric definition** — no target margin, growth rate, or rental-success-rate target is defined anywhere today (see `../01-overview/business-requirements.md`); worth defining once there's real usage data to set realistic targets against.

### Explicitly Not Recommended Without a Clear Business Case

- API versioning (`/v1/`) — reasonable pre-1.0 to defer; revisit once the API has real external integrators depending on it.
- A general-purpose cache layer — nothing observed in this codebase currently indicates a read-performance problem that would justify one.
