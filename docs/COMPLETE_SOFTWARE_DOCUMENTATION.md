# odoSMS — Complete Software Development Documentation

**Single Source of Truth — Full Project Documentation**

This is the one, complete, self-contained documentation file for the odoSMS project (SMS/OTP virtual number rental marketplace, an sms-activate-compatible platform). It is written for a Project Manager, Business Analyst, UI/UX Designer, Frontend Developer, Backend Developer, Database Engineer, QA Engineer, DevOps Engineer, and future Maintenance Developer to each get a complete picture of the project from this file alone.

**Governing rule**: Every requirement, feature, workflow, and business rule documented below reflects the **already-approved and implemented** system, verified directly against the running application and its source code. Nothing here changes, omits, simplifies, or redefines existing business logic. Where a requirement is ambiguous, incomplete, conflicting, or not yet implemented, it is marked `TBD`, `Clarification Required`, or `Recommendation` — never silently resolved by assumption.

**ID scheme used throughout** (identical meaning in every section — defined once here, never redefined elsewhere in this document):

| Prefix | Meaning |
|---|---|
| `REQ-XXX` | Functional requirement |
| `NFR-XXX` | Non-functional requirement |
| `BR-XXX` | Business rule |
| `API-XXX` | API endpoint |
| `DB-XXX` | Database table |
| `TC-XXX` | Test case |
| `ROLE-XXX` | User role |
| `RES-XXX` | Restricted action / access-control rule |
| `C-XX` | Open Clarification Required item |

**Priority order followed while compiling this document**: Business Requirement → Business Logic → System Design → Database Design → API Design → UI/UX → Development → Testing → Deployment → Maintenance.

This document contains no external reference, citation, source link, or "References" section — every claim in it is either a documented rule/decision (with its own ID) or is explicitly marked `TBD` / `Clarification Required` / `Recommendation`. Internal pointers use section numbers within this same file (e.g. "see Section 13"), never a filename or URL.

---

## Table of Contents

1. Project Overview
2. Project Scope
3. Stakeholders
4. User Roles & Permissions
5. Functional Requirements
6. Non-Functional Requirements
7. Business Logic
8. Complete System Workflow
9. System Architecture
10. Technical Stack
11. Frontend Documentation
12. Backend Documentation
13. Database Design
14. ERD
15. API Documentation
16. Authentication & Authorization
17. UI/UX Documentation
18. Admin Dashboard
19. Client/User Dashboard
20. Security Documentation
21. Validation Rules
22. Error Handling
23. Notification System
24. Third-Party Integration
25. File & Storage Management
26. Testing Strategy
27. Test Cases
28. QA & Bug Management
29. Git & Development Workflow
30. Coding Standards
31. Environment Configuration
32. Deployment Documentation
33. CI/CD
34. Logging & Monitoring
35. Backup & Disaster Recovery
36. Performance & Scalability
37. Production Readiness
38. Maintenance & Support
39. Change Management
40. Traceability Matrix
41. Glossary
42. Open Issues / Clarifications
43. Recommendations
44. Final Project Checklist

---

## 1. Project Overview

**Project name**: odoSMS

**Purpose**: odoSMS is an SMS/OTP virtual number rental marketplace. A user pays to temporarily "rent" a phone number for a specific online service (e.g. a messaging app, a social network) in order to receive that service's one-time verification code (OTP) at the rented number, without using their own real phone number.

**Problem statement**: Many online services require phone-number verification during signup. Users who do not want to expose a personal number (privacy, spam avoidance, multi-account use, automation/testing) need a disposable number that can receive exactly one incoming SMS. Sourcing and managing real, working numbers at scale is itself a hard operational problem, which is why this is a paid marketplace rather than a free utility.

**Solution overview**: odoSMS integrates with one or more upstream wholesale SMS-number providers (Section 24), exposes a retail catalog of "services" (Section 5, Services Catalog) at a markup over wholesale cost, and lets a user rent a number, wait for the code, and pay only if a code actually arrives (Business Rule BR-001, Section 7). The platform also exposes an `sms-activate`-compatible automation API (Section 15, Legacy API) so existing third-party tools built against that protocol can point at odoSMS with only an endpoint/key change.

**Target users**:
- Individual end users who need a disposable number for one-off OTP verification.
- Developers/automation users who integrate against the legacy, key-authenticated API to rent numbers programmatically at volume.
- The platform operator (Admin), who manages the service catalog, wholesale provider accounts, user accounts, and pricing.

**Business objective**: Generate revenue on the margin between the wholesale cost paid to the upstream provider (`ProviderServiceMap.providerCostCents`, Section 13) and the retail price charged to the user (`Service.basePriceCents`), only when a rental successfully delivers a code — the platform's core trust proposition to its own users is "no code, no charge" (BR-001).

**System boundaries**: odoSMS is a modular-monolith backend + a single multi-audience frontend web application + a small mobile-backend-for-frontend service (Section 9). It does not include a native mobile client (Phase 2, out of scope per Section 2), does not run its own SMS network (it resells access to third-party wholesale providers, Section 24), and does not itself act as a payment processor (it integrates a third-party crypto payment gateway, Section 24).

**Expected outcome**: A working, production-ready rental marketplace where a user can sign up, deposit funds, rent a number, automatically receive a code via server-side polling, and be charged only on confirmed receipt — with a parallel admin control plane for catalog/provider/user management and a parallel automation API for programmatic customers.

---

## 2. Project Scope

### 2.1 In-Scope (Implemented and Verified)

| Area | In scope |
|---|---|
| Account | Registration, login, session (JWT), profile view, API key generation |
| Rentals | Rent a number for an active service, list/cancel own rentals, automatic status polling, pay-on-receipt charging, expiry with no charge |
| Wallet | View balance and ledger, crypto deposit (via payment gateway), peer-to-peer balance transfer (opt-in gated) |
| Services catalog | Public read-only listing of active services; admin create/update |
| Admin operations | Overview dashboard, user management (balance/ban/limit adjustment), provider account management, service catalog management, transaction ledger view, audit logging of every admin action |
| Legacy/automation API | `sms-activate`-compatible key-authenticated endpoint: getBalance, getNumber, getStatus, setStatus, getPrices |
| Public website | Landing, features, pricing, FAQ, about, contact, legal pages, legacy-API developer docs page |
| Provider abstraction | A single active wholesale SMS-number provider selected and routed through a common interface |

### 2.2 Out of Scope (Not Implemented — Confirmed Deferred, Not Silently Dropped)

| Feature | Status |
|---|---|
| Email verification on signup | Not implemented — `TBD / Clarification Required` (see C-10, Section 42) |
| Password reset flow | UI stub only, no backend flow — `TBD / Clarification Required` (C-10) |
| Two-factor authentication | Not implemented, not currently in scope |
| Referral program (commission, payout) | Data model exists, logic not enforced — Phase 2 (see BR-080, Section 7) |
| Native mobile application | Phase 2 — only a backend-for-frontend service exists today (Section 9) |
| Push notifications (real send) | Event plumbing exists, no actual provider send implemented (Section 23) |
| Email notifications (any kind) | Not implemented |
| Multi-provider automatic failover | Single active provider only; failover is architecturally possible, not implemented (see BR-030, C-02) |
| Invoice PDF generation | Planned, not implemented (see REQ-038) |
| Public "suggest a service" form | Planned, not implemented (see REQ-043) |
| Admin-management UI (add/remove admins) | Not implemented — admin role is environment-variable-driven (see BR-060, C-05) |
| Super Admin / Staff intermediate role | Not implemented — only USER and ADMIN exist (C-06) |
| Fraud/anomaly detection | Not implemented |
| Content management (site announcement editor) | MVP-lite stub only (single banner field), full editor deferred |
| File/document/image upload of any kind | No such feature exists anywhere in the system (Section 25) |

### 2.3 System Boundaries

- odoSMS's backend owns all business logic, data, and the two API surfaces (session API, legacy API). It does not delegate any business rule to the frontend or to a third party.
- The frontend is presentation and session-management only; every authorization decision it makes is a UX convenience, re-verified server-side (Section 16).
- Wholesale number sourcing and actual SMS delivery are delegated entirely to the upstream provider (Section 24) — odoSMS has no telecom infrastructure of its own.
- Payment settlement is delegated entirely to the third-party crypto payment gateway (Section 24) — odoSMS never touches raw payment credentials.

---

## 3. Stakeholders

| Stakeholder | Responsibility / Interaction |
|---|---|
| **Admin** (`ROLE-003`) | Operates the platform: manages the service catalog and pricing, manages wholesale provider accounts and which one is active, manages user accounts (balance adjustment, ban, rental-limit changes), views the full transaction ledger for reconciliation. Every state-changing action is audit-logged (BR-050, BR-051). There is no Super Admin/Staff tier — every admin account has identical, full access (Section 4). |
| **Client / User / Customer** (`ROLE-002`) | The end customer. Registers, deposits funds, rents numbers, receives codes, manages their own wallet and profile, optionally transfers balance to another user (opt-in) and generates an API key for programmatic use. |
| **API-User** (`ROLE-004`) | Not a distinct account type — any User or Admin account that has generated an API key and is calling the legacy, `sms-activate`-compatible endpoint instead of using the dashboard. Same underlying rental/service logic as a session user (BR — see REQ-061). |
| **Guest** (`ROLE-001`) | An unauthenticated visitor — can view the public marketing site, service pricing, and register/log in. |
| **Developer (Frontend/Backend)** | Builds and maintains the system per this document's Sections 11–13, 30. Responsible for keeping business logic (Section 7) unchanged unless a new approved requirement is raised (Section 39, Change Management). |
| **Database Engineer** | Owns schema correctness (Section 13), migrations, indexing (Section 36), and backup/restore readiness (Section 35). |
| **QA Engineer** | Owns the test strategy and test case inventory (Sections 26–27), bug triage and severity/lifecycle process (Section 28). |
| **DevOps Engineer** | Owns environment configuration (Section 31), deployment (Section 32), CI/CD (Section 33), logging/monitoring (Section 34), and backup/DR execution (Section 35). |
| **Project Manager / Business Analyst** | Owns scope sign-off (Section 2), requirement approval, and is the decision-maker for every item marked `Clarification Required` in Section 42 — this document does not resolve those on its own. |
| **Future Maintenance Developer** | Inherits this document as the single source of truth (Section 39, Change Management) — expected to update the relevant section(s) whenever a code change affects requirement, business logic, schema, API, role, or security behavior. |

---

## 4. User Roles & Permissions

### 4.1 Role Definitions

| ID | Role | Purpose |
|---|---|---|
| ROLE-001 | GUEST | An unauthenticated visitor. No session. Can browse the public site and register/log in. |
| ROLE-002 | USER | An authenticated account with `role = user` (the default). Holds a session (JWT). Full access to their own rentals, wallet, and profile. |
| ROLE-003 | ADMIN | An authenticated account whose email is listed in the `ADMIN_EMAILS` environment variable, granted `role = admin` at login (BR-060). Full access to every admin module — there is no partial-admin tier. |
| ROLE-004 | API-USER | Any holder of a valid per-account API key, authenticated via the API-key guard against the legacy endpoint only (Section 15, Section 16). Not a distinct account type — any USER or ADMIN account can also act as an API-USER once it has generated a key. |

### 4.2 Accessible Modules & Allowed Actions Per Role

| Role | Accessible modules | Allowed actions | CRUD permissions | Approval permissions | Administrative permissions |
|---|---|---|---|---|---|
| GUEST | Public website, auth entry pages | Register, log in, browse public service pricing | None | None | None |
| USER | Dashboard (rentals), Wallet, History, Profile | Rent/cancel own rentals; deposit/transfer own wallet; regenerate own API key; view own profile/history | Create/Read/Update on own rentals and own profile data only; no Delete on any financial record (ledger is append-only, BR-040) | None | None |
| ADMIN | Everything USER has (an admin can use the client dashboard too) + Admin Overview, Users, Services, Providers, Payments | Everything USER can do, plus: adjust any user's balance/ban/limit; create/update services; toggle provider active status; view all users' transactions | Full CRUD on `Service`; Update-only on `User` (balance/ban/limit fields, never delete); Update-only on `ProviderAccount` active flag; Read-only on `Transaction` (never edits the ledger) | Implicitly approves/rejects nothing via a formal workflow — admin actions are direct changes, not a request/approval queue (no approval-queue feature exists) | Full: user management, service catalog, provider toggling, audit-logged system-wide visibility |
| API-USER | Legacy API only (`getBalance`, `getNumber`, `getStatus`, `setStatus`, `getPrices`) | Identical rental capability to USER, via API key instead of session | Same rental Create/Read/Update-limited-to-cancel as USER | None | None |

### 4.3 Restricted Actions

| ID | Restriction | Enforcement |
|---|---|---|
| RES-001 | A USER cannot access any admin-only backend route, regardless of frontend state. | Server-side role guard on every admin controller — not bypassable via direct API calls. |
| RES-002 | A USER cannot access another user's rentals, wallet, or profile data — every query is scoped to the authenticated user's own identity. | Every rentals/wallet controller method resolves the acting user from the verified session token, never from a client-supplied user id. |
| RES-003 | A banned user cannot obtain a new session. | Login checks `isBanned` before issuing a session token (BR-061). |
| RES-004 | A user cannot transfer funds unless they have explicitly enabled transfers on their own account. | Wallet transfer logic checks `transfersEnabled`, which defaults to `false` (BR-042). |
| RES-005 | A user cannot rent past their assigned concurrency limit, even via the legacy API. | Rental-creation logic is shared by both API surfaces (REQ-061) — the limit check cannot be bypassed by using one surface over the other. |
| RES-006 | An API key cannot be used to reach any session-guarded route (dashboard/REST API), and a session token cannot be used to reach the legacy API. | Two entirely separate authentication guards, never combined on the same route. |

### 4.4 Role Assignment Process

A role is **not** a value a user or admin sets directly. `USER` is the default for every new registration. `ADMIN` is computed at every login/signup from whether the account's email (case-insensitive) appears in the `ADMIN_EMAILS` environment variable (BR-060) — promoting or demoting an admin is an environment-configuration change, not a database edit or an in-app action, and takes effect on that user's next login/session-refresh, not instantly. **Clarification Required (C-05)**: a real in-app admin-management UI is not implemented; confirm whether this is required before the platform is considered feature-complete or remains an approved deferred item. **Clarification Required (C-06)**: no intermediate role (e.g. support staff who can view but not adjust balances) exists; any such role must be raised as a new approved requirement before being designed or implemented.

---

## 5. Functional Requirements

Every requirement is verified against the implemented system unless marked `TBD`. "User" is the acting role (Section 4).

### 5.1 Authentication & Account

**REQ-001 — User Registration**
- Description: A guest can create a new account with an email and password.
- Purpose: Establish an identity so the platform can track balance, rentals, and permissions.
- User: GUEST
- Preconditions: Guest has a valid, not-already-registered email.
- Main Flow: Guest submits email + password (+ optional referral code) → system validates → password is hashed → account created with `USER` role and a generated referral code → session token issued and returned.
- Alternative Flow: A referral code is supplied and matches an existing user → the new account's `referredById` is linked to that user (see BR-080, referral logic not yet enforced beyond this linkage).
- Validation: Email must be a syntactically valid address; password minimum 8 characters (no maximum currently enforced — see C-4 style gap noted in Section 20 §20.4).
- Expected Result: `201 Created`, session token issued, account usable immediately.
- Error Conditions: Email already registered → Conflict error. Validation failure (bad email format, short password) → Bad Request.
- Edge Cases: Referral code supplied but does not match any user — signup still succeeds, simply without a referral link (no error is raised for an unknown code).

**REQ-002 — User Login**
- Description: A registered user authenticates with email + password to obtain a session.
- Purpose: Re-establish an authenticated session for a returning user.
- User: GUEST
- Preconditions: Account exists.
- Main Flow: User submits email + password → system verifies password hash → checks ban status → issues a session token.
- Alternative Flow: None beyond the error conditions below.
- Validation: Both fields required.
- Expected Result: `200 OK`, session token issued (delivered as an httpOnly cookie by the frontend).
- Error Conditions: Unknown email or wrong password → identical "Invalid email or password" error (deliberately, to avoid leaking which emails are registered). Banned account → a distinct "account suspended" error (RES-003).
- Edge Cases: Login attempt immediately after an admin ban is applied — rejected on this and every subsequent login attempt, but see REQ-006/C-04 for the separate matter of an *already-issued* session.

**REQ-003 — Get Own Profile**
- Description: An authenticated user retrieves their own account details.
- Purpose: Power the profile screen and any client that needs to know balance/role/limits.
- User: USER, ADMIN
- Preconditions: Valid session.
- Main Flow: Client calls the profile endpoint with its session token → system returns id, email, balance, role, rental limit, referral code.
- Alternative Flow: None.
- Validation: N/A (read-only).
- Expected Result: `200 OK` with the account's own data only.
- Error Conditions: No/invalid/expired session → Unauthorized.
- Edge Cases: None beyond standard auth failure.

**REQ-004 — Refresh Session**
- Description: An authenticated user re-issues a session token before it expires.
- Purpose: Sliding-session convenience so an active user is not forced to re-login every 7 days.
- User: USER, ADMIN
- Preconditions: Current session token must still be valid (not expired).
- Main Flow: Client calls refresh with its current, still-valid token → system issues a new token with a fresh 7-day expiry.
- Alternative Flow: None.
- Validation: Token must pass full signature/expiry verification, identical to any protected-route check.
- Expected Result: `200 OK`, new token + account data.
- Error Conditions: Expired or invalid token → Unauthorized (this is a sliding-session re-issue, not a classic separate long-lived refresh-token flow — see C-11, Section 42).
- Edge Cases: A token refreshed one second before its own expiry still succeeds; one second after, it does not — there is no grace window.

**REQ-005 — Generate/Regenerate API Key**
- Description: An authenticated user creates or replaces their legacy-API key.
- Purpose: Enable programmatic access via the `sms-activate`-compatible endpoint (Section 15).
- User: USER, ADMIN
- Preconditions: Valid session.
- Main Flow: User requests key generation → system generates a high-entropy random key → stores only its hash → returns the raw key to the caller.
- Alternative Flow: User already has a key → regenerating overwrites the stored hash, immediately invalidating the old key.
- Validation: N/A.
- Expected Result: `200 OK`, raw key returned — **this is the only moment the raw key is ever shown**; it cannot be retrieved again later, only regenerated.
- Error Conditions: No/invalid session → Unauthorized.
- Edge Cases: Regenerating while an in-flight legacy-API request using the old key is still executing — that in-flight request is unaffected (already authenticated); the next request with the old key fails.

**REQ-006 — Reject Login for Banned Account**
- Description: A banned account cannot obtain a new session.
- Purpose: Give the platform operator an enforcement mechanism against abuse.
- User: GUEST (attempting login)
- Preconditions: Target account has `isBanned = true`.
- Main Flow: Correct credentials supplied → ban check runs before token issuance → request rejected.
- Alternative Flow: None.
- Validation: N/A.
- Expected Result: `401 Unauthorized`, distinct "account suspended" message.
- Error Conditions: N/A — this requirement IS the error-condition behavior for another flow (REQ-002).
- Edge Cases: A user is banned while they already hold a valid, unexpired session token — that existing token remains usable until it naturally expires; the ban is enforced at the *next login*, not against the live token (see C-04, Section 42, and RES-003's scope note).

**REQ-007 (TBD) — Email Verification on Signup**
- `Clarification Required`: Not implemented. No verification email is sent, and no unverified/verified account state exists. Confirm before public launch whether this is mandatory.

**REQ-008 (TBD) — Password Reset Flow**
- `Clarification Required`: Frontend "forgot password" / "reset password" pages exist as UI stubs only; no backend flow (no reset-token generation, no email delivery, no password-update endpoint) exists behind them.

### 5.2 Rentals (Core Feature)

**REQ-010 — Rent a Number**
- Description: A user rents a phone number for a chosen active service.
- Purpose: The platform's central transaction.
- User: USER, API-USER
- Preconditions: User is authenticated; target service exists and is active; user has sufficient balance; user is under their concurrency limit; the currently active provider has a mapping for this service.
- Main Flow: User submits a service code (+ optional area code, carrier, max price) → system validates in the exact order defined in BR-020 (Section 7) → on success, a rental record is created in `WAITING` status at the service's retail price → the rental is scheduled for automatic status polling → response returned with `code: null` (not yet received).
- Alternative Flow: Optional `areaCode`/`carrier` filters are passed through to the provider as preferences, not independently validated by odoSMS itself.
- Validation: See BR-020's exact five-step sequence (Section 7) — service existence/active, max-price ceiling, balance sufficiency, concurrency limit, provider mapping existence.
- Expected Result: `201 Created` — rental id, service name, phone number, `code: null`, status `WAITING`, cost, expiry timestamp.
- Error Conditions: Unknown/inactive service; max-price exceeded; insufficient balance; too many active rentals; no provider mapping for this service — each a distinct, named error (Section 15, API-010).
- Edge Cases: Two rental requests submitted back-to-back that would both individually pass the concurrency check but not together — the check re-runs on each independent request against current state, so the second request correctly sees the first rental's effect.

**REQ-011 — Optional Area/Carrier Filters**
- Description: A rental request may include an area code and/or carrier preference.
- Purpose: Let a user request a number matching specific regional/carrier characteristics where the provider supports it.
- User: USER, API-USER
- Preconditions: Same as REQ-010.
- Main Flow: Filters are included in the rental request and forwarded to the active provider as-is.
- Alternative Flow: Filters omitted — provider chooses any matching number.
- Validation: No odoSMS-side validation of these values beyond their basic type; the provider itself may reject or ignore an unsupported value.
- Expected Result: Same as REQ-010, potentially with a number matching the requested characteristics.
- Error Conditions: A provider rejecting a filtered request surfaces through the same rental-creation error path.
- Edge Cases: A filter value unsupported by the active provider — behavior is provider-dependent, not independently defined by odoSMS.

**REQ-012 — Maximum Price Guard**
- Description: A rental request may specify a maximum acceptable price; the rental is rejected if the service's current price exceeds it.
- Purpose: Let an automation user set a price ceiling so pricing changes never silently overcharge them.
- User: USER, API-USER
- Preconditions: `maxPriceCents` supplied.
- Main Flow: System compares the service's current retail price to the supplied ceiling before any balance check.
- Alternative Flow: `maxPriceCents` omitted — this check is skipped entirely.
- Validation: Must be a positive integer (cents).
- Expected Result: Rental proceeds only if price ≤ ceiling.
- Error Conditions: Price exceeds ceiling → rejected with a distinct `MAX_PRICE_EXCEEDED` error, before the balance check runs (BR-020 step order).
- Edge Cases: Ceiling exactly equal to the current price — passes (the check is "exceeds," not "meets or exceeds").

**REQ-013 — Reject Unknown/Inactive Service**
- Description: A rental for a nonexistent or deactivated service code is rejected.
- Purpose: Prevent renting a number for something not actually offered.
- User: USER, API-USER
- Preconditions: N/A (this is itself a rejection path).
- Main Flow: Service lookup by code fails, or the found service has `isActive = false` → both are treated identically.
- Alternative Flow: None.
- Validation: Service code must resolve to an active `Service` row.
- Expected Result: N/A — this is a failure path.
- Error Conditions: `404 Not Found` — "Unknown or inactive service" (a single, non-distinguishing message; the caller cannot tell "doesn't exist" from "exists but disabled").
- Edge Cases: A service deactivated by an admin mid-request — the very next rental attempt for it fails; any already-`WAITING` rental for it is unaffected (deactivation is not retroactive).

**REQ-014 — Reject Insufficient Balance**
- Description: A rental is rejected if the user cannot afford the service's price.
- Purpose: Core financial guard — the platform never extends credit.
- User: USER, API-USER
- Preconditions: N/A (rejection path).
- Main Flow: User's current balance compared against the service's price after the max-price check passes.
- Alternative Flow: None.
- Validation: `balance >= price`.
- Expected Result: N/A — failure path.
- Error Conditions: `NOT_ENOUGH_BALANCE`.
- Edge Cases: Balance exactly equal to price — passes (the check is "insufficient," i.e. strictly less than).

**REQ-015 — Reject Over Concurrency Limit**
- Description: A rental is rejected once the user's count of currently `WAITING` rentals reaches their configured limit (default 20).
- Purpose: Prevent one account from monopolizing wholesale provider capacity or running unbounded automation.
- User: USER, API-USER
- Preconditions: N/A (rejection path).
- Main Flow: Count of the user's `WAITING` rentals compared to their `rentalLimit`.
- Alternative Flow: An admin has raised or lowered this specific user's limit (BR-022) — the check always uses the current, possibly-customized value.
- Validation: `activeCount < rentalLimit`.
- Expected Result: N/A — failure path.
- Error Conditions: `TOO_MANY_ACTIVE_RENTALS`.
- Edge Cases: A rental resolves (receives a code or expires) and leaves `WAITING` status — it immediately stops counting against the limit, freeing a slot for the next request.

**REQ-016 — List Own Rentals**
- Description: A user retrieves their own rental history, most recent first.
- Purpose: Power the dashboard's live table and the history screen.
- User: USER
- Preconditions: Valid session.
- Main Flow: System returns up to 50 of the user's own rentals with current status and most-recently-received code (if any).
- Alternative Flow: None.
- Validation: N/A (read-only).
- Expected Result: `200 OK`, array of rentals.
- Error Conditions: No/invalid session → Unauthorized.
- Edge Cases: A rental with multiple received codes (multi-SMS service) — only the latest code is surfaced in this list, though all received codes are stored (see Section 13, DB-006).

**REQ-017 — Cancel Own Rental**
- Description: A user cancels a rental that is still awaiting a code.
- Purpose: Let a user free up a concurrency slot and stop polling for a rental they no longer want.
- User: USER, API-USER
- Preconditions: Rental belongs to the requesting user and is currently `WAITING`.
- Main Flow: System verifies ownership and status → tells the provider to release the number → marks the rental `CANCELLED`.
- Alternative Flow: None.
- Validation: Status must be exactly `WAITING` (BR-012).
- Expected Result: `201`/success, no charge incurred.
- Error Conditions: Rental not found or not owned by caller → `404`. Rental already resolved (received/expired/etc.) → rejected with `ACCESS_READY` (BR-012).
- Edge Cases: A cancel request arrives in the same moment a code is received by the polling job — whichever completes first wins; the other sees the now-changed status and is rejected/succeeds accordingly (no explicit lock-ordering guarantee is documented beyond each operation's own atomicity).

**REQ-018 — Automatic Status Polling**
- Description: The system polls the active provider for each `WAITING` rental's status on a fixed interval.
- Purpose: Deliver the received code to the user without requiring a manual "check now" action, and to detect expiry.
- User: (system)
- Preconditions: Rental is `WAITING`.
- Main Flow: Every ~3 seconds, for each `WAITING` rental: check expiry first; if not expired, poll the provider for a code; if a code is present, proceed to REQ-019's charge flow.
- Alternative Flow: Expiry reached before any code arrives → REQ-020.
- Validation: N/A (system process).
- Expected Result: A `WAITING` rental eventually reaches exactly one of `RECEIVED` or `EXPIRED`.
- Error Conditions: A provider call failure during polling is not currently defined with a specific retry/backoff policy — see C-15, Section 42.
- Edge Cases: The provider returns a code on the very same poll cycle the expiry timestamp passes — expiry is checked first each cycle (BR-014), so a code that arrives exactly at the expiry boundary depends on which check the current cycle reaches first, not a guaranteed priority for a same-instant code.

**REQ-019 — Charge Only on Confirmed Receipt**
- Description: A user's balance is debited for a rental only when a code is confirmedly received.
- Purpose: This is the platform's core trust guarantee to its own users (BR-001).
- User: (system)
- Preconditions: A `WAITING` rental's poll cycle detects a code.
- Main Flow: Rental status set to `RECEIVED` → user's balance decremented by the rental's cost (the price locked in at creation, not a re-priced current value) → a ledger transaction is recorded.
- Alternative Flow: None — there is no partial-charge or hold mechanism at any point before this.
- Validation: N/A (system process; the balance sufficiency was already validated at REQ-010 creation time).
- Expected Result: Balance decremented exactly once, ledger updated, rental terminal at `RECEIVED`.
- Error Conditions: None defined as a distinct user-facing error — this is an internal, atomic system operation.
- Edge Cases: A user's balance is separately reduced (e.g. an admin adjustment) between rental creation and code receipt, to below the rental's cost — the charge still proceeds (the balance check happened only at creation time, per BR-020); this can result in a negative balance. **Recommendation**, not a defined rule: see Section 43.

**REQ-020 — Expire With No Charge**
- Description: A rental with no received code within its configured window expires without any charge.
- Purpose: Complete the "no code, no charge" guarantee symmetrically for the failure case.
- User: (system)
- Preconditions: `WAITING` rental's `expiresAt` timestamp has passed.
- Main Flow: Poll cycle's expiry check fires before the provider is polled that cycle → rental marked `EXPIRED` → no balance change, no ledger entry.
- Alternative Flow: None.
- Validation: N/A.
- Expected Result: Rental terminal at `EXPIRED`, balance unaffected.
- Error Conditions: None — this is itself a defined terminal outcome, not an error.
- Edge Cases: See REQ-018's edge case on the expiry/receipt race at the exact boundary instant.

### 5.3 Wallet

**REQ-030 — View Balance & Transaction History**
- Description: A user views their current balance and their 20 most recent ledger transactions.
- Purpose: Financial transparency for the account holder.
- User: USER
- Preconditions: Valid session.
- Main Flow: System returns current `balanceCents` and the 20 most recent `Transaction` rows.
- Alternative Flow: None.
- Validation: N/A (read-only).
- Expected Result: `200 OK`.
- Error Conditions: No/invalid session → Unauthorized.
- Edge Cases: A user with more than 20 historical transactions — only the most recent 20 are returned; there is no way to page further back (see C-09, Section 42).

**REQ-031 — Initiate Crypto Deposit**
- Description: A user requests to deposit funds, minimum $1.00 (100 cents), and receives a payment address from the gateway.
- Purpose: The only funding mechanism for a user's balance.
- User: USER
- Preconditions: Valid session, amount ≥ 100 cents.
- Main Flow: User submits an amount → system creates a pending-deposit record and calls the payment gateway to create an invoice → returns the gateway's payment address/amount/currency to the user.
- Alternative Flow: None.
- Validation: `amountCents >= 100`.
- Expected Result: `201 Created`, gateway payment details returned; balance is **not** yet credited at this point.
- Error Conditions: Amount below minimum → Bad Request.
- Edge Cases: A user initiates a deposit and never sends funds — the pending-deposit record simply remains unresolved indefinitely; no automatic expiry/cleanup of a stale pending deposit is currently defined (related to C-16, Section 42).

**REQ-032 — Credit Balance Only on Confirmed Webhook**
- Description: The user's balance is credited only after the payment gateway's webhook confirms the deposit is finished, with signature verification.
- Purpose: Prevent forged or premature balance credits.
- User: (system)
- Preconditions: A `finished`-status webhook call arrives with a valid signature, matching a known pending deposit.
- Main Flow: Signature verified over the raw request body → matching pending deposit located → in one atomic operation: balance incremented, a `DEPOSIT` ledger entry created, pending-deposit marked finished.
- Alternative Flow: A non-`finished` status webhook (e.g. `confirming`) updates only the pending-deposit's tracked status, no balance change.
- Validation: HMAC signature must verify against the raw bytes of the request body.
- Expected Result: Balance credited exactly once per completed deposit.
- Error Conditions: Invalid/missing signature → `401 Unauthorized`, no processing occurs at all.
- Edge Cases: Webhook references a payment id the system has never seen (e.g. a stale/foreign call) — silently ignored, not treated as an error (gateways are expected to retry).

**REQ-033 — Deposit Webhook Idempotency**
- Description: A repeated delivery of the same "finished" webhook does not double-credit the balance.
- Purpose: Payment gateways may redeliver a webhook; this must never mean money appears twice.
- User: (system)
- Preconditions: The matching pending deposit is already marked finished.
- Main Flow: Status check short-circuits before any balance mutation.
- Alternative Flow: None.
- Validation: `pendingDeposit.status === FINISHED` guard.
- Expected Result: Second (and any subsequent) delivery is a safe no-op.
- Error Conditions: None — this is itself the guard against an error condition (double-crediting).
- Edge Cases: Two webhook deliveries arrive concurrently for the same deposit — the atomic operation in REQ-032 ensures only one can win the finished-transition; the other observes the already-finished state.

**REQ-034 — Peer-to-Peer Transfer (Opt-In)**
- Description: A user transfers balance to another user by email, only if the sender has explicitly enabled transfers on their own account.
- Purpose: Allow balance movement between users while defaulting to disabled as an abuse/fraud guard.
- User: USER
- Preconditions: Sender's `transfersEnabled = true`; recipient email exists and is not the sender's own; sender balance ≥ amount.
- Main Flow: Sender submits recipient email + amount → all four preconditions checked in order (BR-042) → atomic operation: sender debited, recipient credited, two ledger rows created.
- Alternative Flow: None.
- Validation: Amount ≥ 1 cent; recipient email syntactically valid.
- Expected Result: `201`/success.
- Error Conditions: `TRANSFERS_DISABLED`, `CANNOT_TRANSFER_TO_SELF`, `NOT_ENOUGH_BALANCE`, recipient-not-found (`404`) — each a distinct error.
- Edge Cases: Recipient email matches case-insensitively but differs in letter case from the sender's own — still treated as a self-transfer and rejected (BR-042(b) is explicitly case-insensitive).

**REQ-035 — Reject Self-Transfer**
- Description: A transfer to the sender's own email is rejected.
- Purpose: Prevent a meaningless (and potentially exploit-adjacent) no-op transfer.
- User: USER
- Preconditions: N/A (rejection path).
- Main Flow: Recipient email compared case-insensitively to sender's own email before the balance check.
- Validation: See REQ-034.
- Expected Result: N/A — failure path.
- Error Conditions: `CANNOT_TRANSFER_TO_SELF`.
- Edge Cases: See REQ-034's case-insensitivity edge case.

**REQ-036 — Reject Over-Balance Transfer**
- Description: A transfer exceeding the sender's current balance is rejected.
- Purpose: The wallet never goes negative via a transfer.
- User: USER
- Preconditions: N/A (rejection path).
- Validation: `senderBalance >= amount`.
- Expected Result: N/A — failure path.
- Error Conditions: `NOT_ENOUGH_BALANCE`.
- Edge Cases: Amount exactly equal to balance — passes (results in a zero balance, which is valid).

**REQ-037 — Reject Transfer to Unknown Recipient**
- Description: A transfer to an email with no matching account is rejected.
- Purpose: Prevent silent fund loss to a typo'd email.
- User: USER
- Preconditions: N/A (rejection path).
- Validation: Recipient lookup by email must succeed.
- Expected Result: N/A — failure path.
- Error Conditions: `404 Not Found`.
- Edge Cases: None beyond a standard not-found lookup.

**REQ-038 (TBD) — Invoice PDF Generation**
- `Clarification Required`: Planned but not implemented in the backend. No PDF-generation code path exists for any payment.

### 5.4 Services Catalog

**REQ-040 — Public Service Listing**
- Description: Anyone (no authentication) can view all active services with current retail price.
- Purpose: Pre-purchase price transparency, powers the public pricing page and the dashboard's service picker.
- User: GUEST, USER
- Preconditions: None.
- Main Flow: System returns all `isActive = true` services, sorted by name.
- Alternative Flow: None.
- Validation: N/A (read-only, no auth).
- Expected Result: `200 OK`, array of services.
- Error Conditions: None expected under normal operation.
- Edge Cases: Zero active services configured — returns an empty array, not an error.

**REQ-041 — Admin Create Service**
- Description: An admin creates a new service with name, code, retail price, and a mapping to the currently active provider's native service code and wholesale cost.
- Purpose: Catalog management — the mechanism by which new rentable services are added.
- User: ADMIN
- Preconditions: An active provider account must already exist (BR-051) — a service cannot be created with no provider to fulfill it.
- Main Flow: Admin submits service details + provider-side code/cost → system creates the `Service` row and, in the same operation, a `ProviderServiceMap` row against whichever provider account is currently active with the lowest priority value — never a provider chosen freely by the admin.
- Alternative Flow: None.
- Validation: Service code must be unique; price and provider cost must be positive integers (cents).
- Expected Result: `201 Created`, created service returned.
- Error Conditions: Duplicate service code → `409 Conflict`. No active provider account → `404`.
- Edge Cases: An admin intends to map a new service to a *specific* provider other than the current lowest-priority active one — not currently possible through this endpoint; see BR-051 and Section 43 for the related recommendation.

**REQ-042 — Admin Update Service**
- Description: An admin updates a service's price, active status, and/or multiple-SMS flag.
- Purpose: Ongoing catalog/pricing maintenance.
- User: ADMIN
- Preconditions: Service exists.
- Main Flow: Admin submits any subset of the editable fields → system applies the update.
- Alternative Flow: All fields optional — a partial update is valid.
- Validation: Price, if supplied, must be a positive integer.
- Expected Result: `200 OK`, updated service returned.
- Error Conditions: Service not found → `404`.
- Edge Cases: Deactivating a service with existing `WAITING` rentals against it — those rentals are unaffected and continue polling normally; only *new* rentals for that service are blocked (REQ-013).

**REQ-043 (TBD) — Public "Suggest a Service" Form**
- `Clarification Required`: Planned as a Phase 2 item; no submission endpoint or admin review queue exists.

### 5.5 Admin Operations

**REQ-050 — Admin Overview Dashboard**
- Description: An admin sees a live snapshot: total users, active rentals, today's revenue, and the primary provider's balance/health.
- Purpose: Single-glance operational visibility.
- User: ADMIN
- Preconditions: Admin session.
- Main Flow: System aggregates the four metrics and returns them together.
- Validation: N/A (read-only).
- Expected Result: `200 OK`.
- Error Conditions: No/invalid admin session → Unauthorized/Forbidden.
- Edge Cases: No active provider configured — the provider portion of the response reflects a "none configured" state rather than erroring the whole request.

**REQ-051 — List Users**
- Description: An admin lists all users with balance, rental limit, and ban status.
- User: ADMIN
- Preconditions: Admin session.
- Main Flow: System returns up to 200 users, most recent signup first.
- Validation: N/A.
- Expected Result: `200 OK`.
- Error Conditions: Unauthorized/Forbidden for a non-admin.
- Edge Cases: More than 200 users exist — only the most recent 200 are shown; no pagination beyond this window (C-09, Section 42).

**REQ-052 — Adjust User Balance / Ban / Rental Limit**
- Description: An admin adjusts a user's balance (signed delta), toggles ban status, and/or changes their rental limit.
- Purpose: The operational lever for financial correction, abuse response, and limit customization.
- User: ADMIN
- Preconditions: Target user exists.
- Main Flow: Admin submits any subset of {balance delta, ban flag, new limit} → system applies the change → writes an audit-log entry (who, what, target, payload) → if a balance delta was included, also writes an `ADMIN_ADJUSTMENT` ledger transaction (BR-050).
- Alternative Flow: All fields optional — any subset may be adjusted in one call.
- Validation: Balance delta must be a signed integer (cents); rental limit must be a non-negative integer.
- Expected Result: `200 OK`, updated user returned.
- Error Conditions: User not found → `404`.
- Edge Cases: A balance-decreasing adjustment that would take the user's balance negative — no guard prevents this at the admin layer (unlike the rental/transfer paths, which check sufficiency first); this is an intentional administrative override, not a bug, but is noted for awareness.

**REQ-053 — List / Toggle Provider Accounts**
- Description: An admin lists all provider accounts (ordered by priority) and toggles a provider's active status.
- Purpose: The operational switch controlling which wholesale provider fulfills new rentals.
- User: ADMIN
- Preconditions: Admin session.
- Main Flow: List returns all provider accounts; toggle sets `isActive` on one.
- Validation: `isActive` must be boolean.
- Expected Result: `200 OK` for both.
- Error Conditions: Unauthorized/Forbidden for a non-admin.
- Edge Cases: Deactivating the only active provider — no new rentals can be created afterward (REQ-010 will fail its "no provider mapping" check) until a provider is reactivated; existing `WAITING` rentals continue polling against whichever provider they were originally created against.

**REQ-054 — View All Transactions**
- Description: An admin views a cross-user transaction feed for reconciliation.
- User: ADMIN
- Preconditions: Admin session.
- Main Flow: System returns up to 200 transactions, most recent first, each including the owning user's email.
- Validation: N/A (read-only).
- Expected Result: `200 OK`.
- Error Conditions: Unauthorized/Forbidden.
- Edge Cases: Same 200-row cap limitation as REQ-051 (C-09).

**REQ-055 — Audit Log Every State-Changing Admin Action**
- Description: Every service create/update, user adjustment, and provider toggle is recorded to an audit log with the acting admin's identity.
- Purpose: Accountability and forensic traceability for administrative power.
- User: (system, triggered by ADMIN actions)
- Preconditions: One of the covered actions occurs.
- Main Flow: The action's own database write is accompanied, in the same logical operation, by an audit-log row (admin id, action name, target entity, change payload).
- Validation: N/A.
- Expected Result: A complete, append-only administrative history.
- Error Conditions: None distinct.
- Edge Cases: There is currently no UI screen to *read* this audit log — it is a write-only trail from the interface's perspective, queryable only via direct database access (a gap identified while cross-checking this requirement — see Section 42, C-28).

### 5.6 Legacy / Automation API

**REQ-060 — `sms-activate`-Compatible Endpoint**
- Description: A single endpoint, authenticated by API key rather than session, supports the actions: getBalance, getNumber, getStatus, setStatus (cancel/finish), getPrices.
- Purpose: Drop-in compatibility for existing third-party tooling built against the widely-used `sms-activate` protocol.
- User: API-USER
- Preconditions: Valid, unbanned API key.
- Main Flow: Caller supplies the key + an `action` parameter (+ action-specific parameters) → system dispatches to the matching internal handler, reusing the exact same rental/service business logic as the session API (REQ-061) → returns a plain-text-encoded response per the legacy protocol's convention (Section 15).
- Alternative Flow: `getPrices` alone returns a JSON string body under the same content type, matching the legacy protocol's specific convention for that one action.
- Validation: Key must resolve to a real, unbanned user; action-specific parameters validated per action (Section 15, Section 21).
- Expected Result: Always `200 OK` at the HTTP layer for a successfully-dispatched action — outcome (success or business error) is encoded in the text body itself, not the HTTP status (matching the third-party protocol's own convention).
- Error Conditions: Missing/invalid key → `401 BAD_KEY`. Banned user → `401 BANNED`. Unrecognized action → `BAD_ACTION` (still HTTP 200).
- Edge Cases: A rental-creation failure via this endpoint is translated to one of a fixed set of legacy-protocol string codes (BR-070) rather than the raw internal error message — the mapping is a distinct, intentional translation layer.

**REQ-061 — Shared Business Logic, No Duplication**
- Description: The legacy API uses the exact same underlying rental/service business logic as the session-based REST API.
- Purpose: Guarantee the two API surfaces can never silently drift into inconsistent behavior.
- User: (system, structural)
- Preconditions: N/A.
- Main Flow: The legacy controller calls the same service-layer methods (rental creation, cancellation, service lookup) that the session API's controllers call — no duplicated validation or business-rule implementation exists anywhere in the legacy path.
- Validation: N/A (structural/architectural requirement, not a runtime check).
- Expected Result: Identical business behavior regardless of which API surface a request arrives through.
- Error Conditions: N/A.
- Edge Cases: None — this requirement's entire purpose is to eliminate a class of edge case (surface-specific divergent behavior) by construction.

### 5.7 Public Website

**REQ-070 — Public Pages, No Authentication**
- Description: The system serves a landing page, pricing page (live data), login/signup, contact, privacy policy, and terms pages with no authentication required.
- User: GUEST
- Preconditions: None.
- Main Flow: Any visitor loads these routes directly.
- Validation: N/A.
- Expected Result: Page renders; pricing page reflects live service data (REQ-040).
- Error Conditions: None expected.
- Edge Cases: None.

**REQ-071 — Redirect Unauthenticated Visitor Away From Protected Routes**
- Description: An unauthenticated visitor attempting to reach a client-dashboard or admin-dashboard route is redirected to login.
- Purpose: UX-layer convenience — prevents a flash of a protected page before the backend would reject the underlying data calls anyway.
- User: GUEST
- Preconditions: No valid session present.
- Main Flow: Route-level check runs before the protected page renders → redirect to login.
- Validation: N/A.
- Expected Result: Redirect, not a rendered protected page.
- Error Conditions: N/A.
- Edge Cases: This is a frontend-only convenience, not the actual security boundary (Section 16) — a direct API call bypassing the frontend entirely is independently rejected server-side regardless of this requirement's behavior.

**REQ-072 — Redirect Non-Admin Away From Admin Routes**
- Description: An authenticated non-admin user attempting to reach an admin-dashboard route is redirected back to their own dashboard.
- User: USER
- Preconditions: Valid session, `role !== admin`.
- Main Flow: Route-level check runs before the admin page renders → redirect.
- Validation: N/A.
- Expected Result: Redirect, not a rendered admin page.
- Error Conditions: N/A.
- Edge Cases: Same frontend-vs-backend boundary note as REQ-071 (RES-001 is the actual enforcement).

---

## 6. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-001 | Performance | Rental status shall be polled server-side at ~3-second intervals per active rental. |
| NFR-002 | Reliability | Wholesale provider access shall go through a single abstraction interface so no rental/wallet logic depends on a specific provider's API shape. |
| NFR-003 | Security | All authenticated endpoints shall enforce authorization server-side, not only in the frontend UI. |
| NFR-004 | Security / Data Integrity | All monetary fields shall be stored as integer cents to avoid floating-point rounding errors. |
| NFR-005 | Availability | The application stack shall run as a fully self-contained containerized environment requiring no locally installed database/broker/cache. |
| NFR-006 | Data Integrity | Every balance-changing operation shall be wrapped in an atomic database transaction. |
| NFR-007 | Maintainability | Business logic shall live in the service layer, not in controllers, so the same logic is reused across the session API and the legacy API. |
| NFR-008 | Performance | p95 API response time < 300ms for read endpoints (GET); < 800ms for rental creation (POST /rentals — includes one synchronous network round-trip to the active SMS provider, which dominates the latency budget). Proposed default, not backed by load-test data — revisit once real traffic/APM data exists. |
| NFR-009 | Scalability | 20 concurrent WAITING rentals per user (`User.rentalLimit`, admin-adjustable per account) and 120 requests/minute/IP (global `ThrottlerModule` in app.module.ts) remain the enforced capacity limits — proposed as the approved targets for the current single-instance modular-monolith deployment (Section 9.3), not just engineering defaults. Revisit alongside any move to horizontal scaling (C-14). |

Additional non-functional characteristics, documented in full in their dedicated sections rather than repeated here: usability and accessibility (Section 17), compatibility (Section 10–11), maintainability conventions (Section 30), and security posture in full (Section 20).

---

## 7. Business Logic

This is the most critical section of this document. Every rule below is extracted directly from the implemented, verified system. **No rule in this section has been altered, simplified, or reinterpreted** — each is a precise record of approved behavior. No business logic in this section may be changed by a future documentation pass without a corresponding approved requirement change (Section 39).

### 7.1 Core Business Model

**BR-001 — Pay-on-receipt only.**
- Business purpose: The platform's core trust guarantee — a user only pays for a rental that actually worked.
- Trigger: A `WAITING` rental's poll cycle detects a received verification code.
- Conditions: Rental must be in `WAITING` status at the moment of detection.
- Required data: Rental id, user id, rental cost.
- Calculation: Balance decremented by exactly `Rental.costCents` (the price locked in at creation — see BR-021).
- Validation: None re-run at this point (balance sufficiency was already validated at creation, BR-020).
- Decision logic: Code detected → charge. No code detected → no charge (ever).
- Status transition: `WAITING → RECEIVED`.
- Success behavior: Balance decremented, ledger entry created, rental terminal.
- Failure behavior: N/A — this rule has no failure branch of its own (a provider poll failure is a separate concern, C-15).
- Exception: None.
- Edge case: No balance hold, deduction, or reservation occurs at rental-creation time — the entire cost is contingent on this single trigger.

**BR-002 — No charge on expiry or cancellation.**
- Business purpose: Completes the "no code, no charge" guarantee symmetrically.
- Trigger: A `WAITING` rental's `expiresAt` timestamp passes with no code received, or the user cancels while `WAITING`.
- Conditions: Rental must not have already transitioned to `RECEIVED`.
- Required data: Rental id.
- Calculation: None — no monetary operation occurs.
- Validation: N/A.
- Decision logic: Expiry or cancellation reached first → no charge, ever, under any circumstance.
- Status transition: `WAITING → EXPIRED` or `WAITING → CANCELLED`.
- Success behavior: Rental terminal, balance unaffected.
- Failure behavior: N/A.
- Exception: None.
- Edge case: This rule has no exceptions — there is no scenario in the implemented system where an expired or cancelled rental incurs any charge.

### 7.2 Rental Status Lifecycle

**BR-010 — Status set.**
- Business purpose: Establish a single, unambiguous lifecycle state for every rental so no code path can ever treat one rental as being in two states at once.
- Trigger: N/A — this is a structural/definitional rule enforced by the schema's status field, not an event-triggered rule.
- Conditions: N/A.
- Required data: The rental's current status value.
- Calculation: N/A.
- Validation: The status value must be one of exactly five defined values: `WAITING`, `RECEIVED`, `CANCELLED`, `EXPIRED`, `FINISHED` — no other value is representable.
- Decision logic: N/A — a structural constraint, not a runtime decision.
- Status transition: N/A (this rule defines the status set itself, not a specific transition — see BR-011 for transition rules).
- Success behavior: Every rental, at every point in time, has exactly one well-defined status.
- Failure behavior: N/A — enforced at the schema level, not a runtime failure path.
- Exception: None.
- Edge case: None — this is a closed set; a sixth status value cannot be represented anywhere in the system.

**BR-011 — Terminal states are immutable.**
- Business purpose: Guarantee that once a rental's outcome is decided, it can never be silently altered later — a trust and auditability property for both the user and the platform's own financial records.
- Trigger: Any attempt to change a rental's status after it has already left `WAITING`.
- Conditions: Rental's current status is one of `RECEIVED`, `CANCELLED`, `EXPIRED`, `FINISHED`.
- Required data: The rental's current status.
- Calculation: N/A.
- Validation: No code path in the implemented system writes a new status onto a rental already in a terminal state.
- Decision logic: `WAITING` may transition to exactly one of the four terminal states, exactly once; from a terminal state, no further transition exists in the implemented system.
- Status transition: Terminal state → (none — terminal states do not transition further).
- Success behavior: A rental's final outcome, once reached, is permanent.
- Failure behavior: N/A — there is no code path that attempts and fails this; the guarantee holds by the absence of any such code path, not by an explicit rejection.
- Exception: None.
- Edge case / gap: `FINISHED` is a defined status option but no current code path ever sets a rental to it — see C-01, Section 42.

**BR-012 — Cancellation guard.**
- Business purpose: Prevent cancelling a rental that has already resolved (received a code or otherwise concluded), protecting the integrity of an already-decided outcome.
- Trigger: A user- or API-initiated cancel request.
- Conditions: `status === WAITING`; the rental must also belong to the requesting user (ownership check).
- Required data: Rental id, requesting user's id, the rental's current status and owning user id.
- Calculation: N/A.
- Validation: Ownership match and exact status match are both required before proceeding.
- Decision logic: If both conditions hold, proceed with cancellation. If either fails, reject.
- Status transition: `WAITING → CANCELLED` (success path only).
- Success behavior: The provider is told to release the number, the rental is marked `CANCELLED`, and no charge occurs (BR-002).
- Failure behavior: A status mismatch is rejected with error code `ACCESS_READY`; an ownership mismatch is rejected as not-found.
- Exception: None.
- Edge case: This exact rejection code (`ACCESS_READY`) is reused, unmodified, by the legacy API's cancel-equivalent action (BR-071) — it is not re-derived per API surface.

**BR-013 — Automatic status polling.**
- Business purpose: Deliver a received code to the user without requiring a manual "check now" action, and detect expiry in a timely, bounded manner.
- Trigger: A scheduled, recurring timer, maintained independently per `WAITING` rental.
- Conditions: Rental status is `WAITING`.
- Required data: Rental id, its expiry timestamp, its provider-side identifier.
- Calculation: N/A.
- Validation: N/A (system process, not user input).
- Decision logic: Check the rental; if it did not resolve this cycle, re-enqueue the same check again roughly 3 seconds later; repeat until the rental leaves `WAITING`.
- Status transition: N/A directly (the polling mechanism itself does not set a status — BR-001 and BR-014 do, based on what a given cycle finds).
- Success behavior: Every `WAITING` rental is actively checked on a short, bounded interval without manual intervention.
- Failure behavior: A provider call failure during a poll cycle is not currently defined with a specific retry/backoff policy — see C-15, Section 42.
- Exception: None beyond the noted gap.
- Edge case: The interval is a target, not a hard real-time guarantee — a rental could in principle be checked slightly later than exactly 3 seconds if the underlying job queue is under load.

**BR-014 — Expiry check precedes provider poll.**
- Business purpose: Avoid an unnecessary outbound provider call for a rental that is already going to expire this cycle, and guarantee expiry is never missed merely because a provider call happened to be attempted first.
- Trigger: Each poll cycle for a given `WAITING` rental.
- Conditions: The rental's expiry timestamp compared against the current time.
- Required data: The rental's expiry timestamp.
- Calculation: `now >= expiresAt`.
- Validation: N/A.
- Decision logic: If expired, mark the rental `EXPIRED` and skip the provider call for this cycle entirely. If not yet expired, proceed to poll the provider.
- Status transition: `WAITING → EXPIRED` (on the expired branch only; the not-yet-expired branch causes no transition by itself).
- Success behavior: An expired rental is marked expired promptly, without wasting a provider call.
- Failure behavior: N/A.
- Exception: None.
- Edge case: A code arrives at the provider in the same instant the expiry passes — since expiry is checked first by this rule's construction, that cycle marks the rental `EXPIRED` without ever seeing the code (see REQ-018's edge case, Section 5.2).

### 7.3 Rental Creation — Validation Order

**BR-020 — Validation sequence (exact order as implemented).**
- Business purpose: Deterministic, documented error precedence so an API consumer can reliably interpret which specific condition failed, even when a request would fail more than one check at once.
- Trigger: A rental-creation request.
- Conditions checked, in this exact order, each short-circuiting the request on failure:
  1. Service must exist and be active (else "Unknown or inactive service," `404`).
  2. If a max-price ceiling was supplied, the service's price must not exceed it (else `MAX_PRICE_EXCEEDED`).
  3. User must have sufficient balance — `balance >= service price` (else `NOT_ENOUGH_BALANCE`).
  4. User's count of `WAITING` rentals must be below their `rentalLimit` (else `TOO_MANY_ACTIVE_RENTALS`).
  5. The active provider must have a mapping entry for this service (else "Service not available from the active provider," `404`).
- Required data: Service record (existence, active flag, price), the caller's optional max-price ceiling, the user's current balance, the user's current count of `WAITING` rentals and their `rentalLimit`, the provider-service mapping table.
- Calculation: Balance comparison (`balance >= price`) and count comparison (`activeCount < rentalLimit`).
- Validation: Each of the five listed conditions is itself a validation gate; all five must pass.
- Decision logic: All five must pass, in order, for rental creation to proceed; failing any one halts processing immediately without evaluating the remaining steps.
- Status transition: (none yet — a passing request proceeds to actual rental creation, which sets the initial status; see BR-021's context) → `WAITING` on full success.
- Success behavior: Rental created in `WAITING` status at the service's current retail price (BR-021).
- Failure behavior: The request is rejected with the specific named error for whichever of the five conditions failed first, per the fixed order above.
- Exception: **This exact order is business-significant and must never be silently reordered** — reordering it would change which error an API consumer receives for a request that fails more than one check simultaneously, which downstream automation may depend on.
- Edge case: A request that would fail both the balance check (step 3) and the concurrency-limit check (step 4) simultaneously always reports the balance failure first, never the concurrency one, by construction of this order.

**BR-021 — Rental cost is the retail price, never the wholesale cost.**
- Business purpose: Guarantee the user is always charged the published retail price, and that the platform's wholesale margin is never exposed to, or dependent on, the user-facing charge.
- Trigger: Rental creation (immediately following a successful BR-020 validation pass).
- Conditions: N/A — applies unconditionally to every created rental.
- Required data: The service's current retail price at the moment of creation.
- Calculation: `Rental.costCents := Service.basePriceCents`, captured at creation time.
- Validation: N/A.
- Decision logic: N/A — a direct, unconditional assignment, not a branching decision.
- Status transition: N/A (this rule concerns the cost field, not the status field).
- Success behavior: The rental's locked-in cost never changes even if the service's price is later edited by an admin.
- Failure behavior: N/A.
- Exception: None — the wholesale cost (`ProviderServiceMap.providerCostCents`) is never substituted for the retail price under any circumstance.
- Edge case: An admin changes a service's price while a `WAITING` rental for that service already exists — the existing rental's cost is unaffected; only new rentals created afterward see the new price.

**BR-022 — Concurrency limit is per-user, admin-adjustable.**
- Business purpose: Prevent one account from monopolizing wholesale provider capacity or running unbounded automation, while still allowing a legitimate high-volume user to be granted more capacity by an admin.
- Trigger: Rental creation (the limit is checked, per BR-020 step 4); separately, an admin adjustment action (the limit is changed).
- Conditions: N/A for the default value; for an override, an admin must explicitly supply a new value.
- Required data: The account's `rentalLimit` field (default 20).
- Calculation: N/A.
- Validation: An admin-supplied new limit must be a non-negative integer (Section 21).
- Decision logic: The limit used in BR-020's check is always the account's current value, whether it is still the default or has been admin-overridden.
- Status transition: N/A.
- Success behavior: Each account's concurrency ceiling is exactly its current `rentalLimit` value at the moment of any rental-creation check.
- Failure behavior: N/A (the limit-exceeded failure itself is BR-020 step 4's concern; this rule only concerns where the limit value comes from).
- Exception: None.
- Edge case: Lowering a user's limit below their current count of active `WAITING` rentals does not cancel any existing rental — it only blocks *new* rentals until the count naturally drops below the new, lower limit.

### 7.4 Provider Selection

**BR-030 — Single active-provider selection, chosen at process boot by configuration, not per-request from the database.**
- Business purpose: Simplicity and predictability for the current stage — every rental in the current release is fulfilled by exactly one, currently-active provider, with no ambiguity about which provider serves a given request.
- Trigger: Application process startup (adapter selection happens once, at boot); each subsequent rental creation then reuses that already-selected adapter (BR-020 step 5's mapping lookup depends on it).
- Conditions: The `PROVIDER_MODE` environment variable's value at boot (`mock`, `live`, or `tellabot` — Section 31) — **not** any database field.
- Required data: The `PROVIDER_MODE` environment variable.
- Calculation: N/A.
- Validation: N/A.
- Decision logic: The router component reads `PROVIDER_MODE` exactly once, at construction, and holds a fixed reference to the corresponding adapter for the lifetime of the process — it is never re-evaluated per request and never reads the database to decide which adapter class to use.
- Status transition: N/A.
- Success behavior: Every rental request resolves to the one adapter selected at boot.
- Failure behavior: If the resolved adapter's corresponding `ProviderAccount` row does not exist, or has no mapping for the requested service, rental creation fails at BR-020 step 5 (the "no provider mapping" error).
- Exception: Automatic multi-provider failover is architecturally anticipated at the interface level but is **not implemented** — see C-02, Section 42.
- Edge case / **discovered discrepancy (C-29)**: `ProviderAccount.isActive` and `ProviderAccount.priority` exist as schema fields (DB-003) and are exposed in the admin panel's provider-toggle screen (API-058, Section 18.4), which reads as though toggling a provider's active status changes which provider fulfills new rentals. **It does not** — the router's adapter selection is driven solely by the `PROVIDER_MODE` environment variable, read once at process boot, and never consults `isActive`/`priority` at all. Toggling `isActive` in the admin UI currently has no effect on live rental routing; it is a display/record-keeping flag only in the current implementation. See C-29, Section 42.
- Edge case: Switching which provider is active mid-operation does not affect a rental already `WAITING` against the previously active provider — that rental continues polling against the provider it was originally created against (Section 8.6's workflow note).

**BR-031 — Provider-service mapping is required, not inferred.**
- Business purpose: Guarantee a rental is never created for a service the active provider cannot actually fulfill.
- Trigger: Rental creation (BR-020 step 5).
- Conditions: An explicit mapping row must exist linking the requested service to the currently active provider account.
- Required data: The service id, the active provider account id, the provider-service mapping table.
- Calculation: N/A.
- Validation: An exact-match lookup on the (service, provider) pair, relying on the mapping table's composite unique constraint (Section 13, DB-004).
- Decision logic: Mapping exists → proceed. Mapping absent → reject.
- Status transition: N/A.
- Success behavior: Rental creation proceeds only when fulfillment against the active provider is actually possible.
- Failure behavior: Rejected with "Service not available from the active provider" (`404`).
- Exception: There is no fallback or auto-mapping — this rule has no exception path; a missing mapping is always a hard rejection, never a silent substitution to a different provider.
- Edge case: A service that was rentable becomes unrentable the moment its provider mapping is removed, or the moment the active provider is switched to one without a mapping for it — this takes effect immediately for the very next rental attempt.

### 7.5 Wallet & Ledger

**BR-040 — Every balance change produces exactly one ledger row per account affected.**
- Business purpose: Guarantee a complete, auditable financial history for every account — no balance change may ever happen "silently," without a corresponding permanent record.
- Trigger: Any operation that changes a user's balance (rental charge, deposit, transfer, admin adjustment).
- Conditions: N/A — applies unconditionally to every balance-changing operation in the system.
- Required data: The affected user's id, the change amount, the resulting balance, and a transaction type.
- Calculation: `balanceAfterCents` is recorded as the balance immediately after the change is applied.
- Validation: N/A — this is an invariant enforced by code discipline: every balance-changing service method also writes its corresponding ledger row within the same atomic operation.
- Decision logic: N/A.
- Status transition: N/A (this rule concerns ledger records, not rental status).
- Success behavior: Every balance change has exactly one corresponding, permanent ledger row.
- Failure behavior: N/A — there is no code path that changes a balance without the accompanying ledger write.
- Exception: The ledger is append-only — no code path updates or deletes an existing row, ever, under any circumstance.
- Edge case / gap: `RENTAL_REFUND` and `REFERRAL_COMMISSION` are defined transaction types with no current code path that ever creates a transaction of either kind — see C-03, Section 42.

**BR-041 — Deposit flow (complete, step by step).**
- Business purpose: Credit a user's balance only for a genuinely completed, verifiably-authentic payment, while remaining safe against duplicate or forged gateway callbacks.
- Trigger: (Initiation) a user requests a deposit. (Completion) the payment gateway calls the deposit webhook.
- Conditions, in this exact required order:
  (a) User requests a deposit of at least $1.00 (100 cents).
  (b) A pending-deposit record is created with status `WAITING` and the gateway's payment id.
  (c) The gateway later calls the deposit webhook; its signature is verified over the raw request body before any further processing.
  (d) If the webhook's payment id is unknown to the system, it is silently ignored (gateways are expected to retry callbacks; an unknown id is not an error condition).
  (e) If the matching pending-deposit is already `FINISHED`, the webhook is a no-op (idempotency guard, REQ-033).
  (f) If the webhook's status is not `finished`, only the pending-deposit's tracked status is updated (mapped via a fixed status table: waiting/confirming/finished/failed/expired).
  (g) On a `finished` status, in one atomic transaction: the user's balance is incremented by the webhook's confirmed amount, a `DEPOSIT` ledger transaction is created carrying the resulting balance, and the pending-deposit is marked `FINISHED`.
- Required data: The deposit amount, the gateway payment id, the webhook's raw request body and signature header, the matching pending-deposit record, the webhook's reported status.
- Calculation: The user's new balance is the prior balance plus the webhook's confirmed amount (step g).
- Validation: The deposit amount must be ≥ 100 cents at initiation (REQ-031); the webhook's HMAC signature must verify against the raw request bytes (step c) before any other processing occurs.
- Decision logic: Steps (c) through (g) form a strict decision chain — each step's outcome determines whether processing continues to the next or stops there.
- Status transition (on `PendingDeposit`): `WAITING → CONFIRMING/FAILED/EXPIRED` (step f, non-finished statuses) or `WAITING → FINISHED` (step g).
- Success behavior: Balance credited exactly once, ledger updated, pending-deposit marked finished (step g only).
- Failure behavior: An invalid/missing signature is rejected outright at step (c), `401 Unauthorized`, with no further processing; an unknown payment id or an already-finished deposit are treated as safe no-ops, not errors (steps d, e).
- Exception: Every one of these seven steps is required in this exact order — step (c)'s signature check must occur before step (d)'s lookup, never after.
- Edge case: Two webhook deliveries arriving concurrently for the same deposit — the atomic operation in step (g) ensures only one can win the finished-transition; the other observes the already-finished state via step (e).

**BR-042 — Transfer preconditions (all must hold, in this order).**
- Business purpose: Allow balance movement between users while defaulting to disabled as an abuse/fraud guard, and preventing a handful of specific misuse patterns (self-transfer, over-balance transfer, transfer to a nonexistent account).
- Trigger: A transfer request.
- Conditions, in this exact required order:
  (a) Sender's `transfersEnabled` must be `true` (default `false` — an explicit opt-in required).
  (b) Recipient email (compared case-insensitively) must not equal the sender's own email.
  (c) Sender's balance must be ≥ the transfer amount.
  (d) A user with the recipient email must exist.
- Required data: The sender's `transfersEnabled` flag and balance, the recipient email, the transfer amount.
- Calculation: Balance comparison (`senderBalance >= amount`) for condition (c).
- Validation: Each of the four conditions is itself a validation gate; all four must pass, in order.
- Decision logic: All four must pass for the transfer to proceed to BR-043's execution; failing any one halts processing immediately.
- Status transition: N/A (this rule concerns wallet balances, not rental status).
- Success behavior: Processing proceeds to BR-043's atomic execution only once all four conditions pass.
- Failure behavior: violating (a) → `TRANSFERS_DISABLED`; (b) → `CANNOT_TRANSFER_TO_SELF`; (c) → `NOT_ENOUGH_BALANCE`; (d) → `404 Not Found`.
- Exception: None — all four conditions are checked on every transfer request without exception.
- Edge case: Recipient email matches case-insensitively but differs in letter case from the sender's own — still treated as a self-transfer and rejected under condition (b), which is explicitly case-insensitive.

**BR-043 — Transfer is atomic and bidirectionally ledgered.**
- Business purpose: Guarantee a transfer either fully happens or not at all — never a state where the sender is debited but the recipient is not credited, or vice versa.
- Trigger: A transfer request that has passed all four of BR-042's preconditions.
- Conditions: All of BR-042's preconditions already satisfied.
- Required data: Sender id, recipient id, transfer amount.
- Calculation: Sender's new balance = prior balance − amount; recipient's new balance = prior balance + amount.
- Validation: N/A (already validated by BR-042).
- Decision logic: N/A — execution is unconditional once BR-042 has passed.
- Status transition: N/A (wallet balances, not rental status).
- Success behavior: In one database transaction: the sender's balance is decremented, the recipient's balance is incremented, and two ledger rows are created — `TRANSFER_OUT` for the sender (negative amount) and `TRANSFER_IN` for the recipient (positive amount) — each carrying the counterparty's email in its metadata.
- Failure behavior: N/A — by the point this rule executes, failure is no longer possible (BR-042 has already screened out every failure case).
- Exception: None.
- Edge case: The transfer amount is exactly equal to the sender's balance — this is valid and results in a zero balance for the sender, not a rejection.

### 7.6 Admin Adjustments

**BR-050 — Every admin balance/ban/limit change is dual-recorded.**
- Business purpose: Accountability and forensic traceability for administrative power over user accounts and finances.
- Trigger: An admin submits a balance adjustment, ban-status change, and/or rental-limit change for a target user.
- Conditions: The target user must exist.
- Required data: The acting admin's identity, the target user id, the specific field(s) changed, and the new value(s).
- Calculation: If a balance delta was included, the target user's new balance = prior balance + (signed) delta.
- Validation: A balance delta must be a signed integer; a new rental limit must be a non-negative integer (Section 21).
- Decision logic: N/A — every covered change type is unconditionally dual-recorded; there is no covered change that skips the audit/ledger write.
- Status transition: N/A (user account fields, not rental status).
- Success behavior: An audit-log row is written (who, what action, target, metadata) and, if a balance change was included, an `ADMIN_ADJUSTMENT` ledger transaction is additionally written.
- Failure behavior: Target user not found → `404`, no change and no audit/ledger write occurs.
- Exception: None.
- Edge case: A balance-decreasing adjustment that would take the user's balance negative — no guard prevents this at the admin layer (unlike the rental/transfer paths, which check sufficiency first); this is an intentional administrative override, not a defect, but is flagged for awareness (Section 43, Recommendation 1).

**BR-051 — Service creation always maps to the currently active provider.**
- Business purpose: Guarantee a newly created service is immediately rentable, never left in a state with no provider able to fulfill it.
- Trigger: Admin service-creation request.
- Conditions: An active provider account must already exist.
- Required data: The set of provider accounts and their `isActive`/`priority` fields; the submitted service details and provider-side code/cost.
- Calculation: N/A.
- Validation: The submitted service code must be unique; price and provider cost must be positive integers (Section 21).
- Decision logic: The mapping is always created against whichever provider account currently has `isActive = true` and the lowest `priority` value — never a provider chosen freely by the admin at creation time.
- Status transition: N/A.
- Success behavior: The service row and its provider-service mapping row are created together, in the same operation.
- Failure behavior: Duplicate service code → `409 Conflict`; no active provider account → `404`, and no service row is created.
- Exception: None — there is no path to create a service without simultaneously creating its mapping.
- Edge case: An admin intends to map a new service to a *specific* provider other than the current lowest-priority active one — not currently possible through this operation (see the related Recommendation, Section 43).

### 7.7 Authentication & Role Logic

**BR-060 — Role is derived, not stored.**
- Business purpose: Keep administrative access tied to a centrally-controlled configuration value rather than a database field any code path could accidentally or maliciously alter.
- Trigger: Every login and every signup.
- Conditions: The account's email (case-insensitive) is checked against the platform's configured admin-email list.
- Required data: The account's email, the current admin-email list.
- Calculation: N/A.
- Validation: N/A.
- Decision logic: Email found in the list → role = `admin`. Not found → role = `user`.
- Status transition: N/A (this concerns the role claim, not rental status).
- Success behavior: The resolved role is embedded in the newly issued session token's payload.
- Failure behavior: N/A — this rule always resolves to one of exactly two roles; there is no failure branch.
- Exception: None.
- Edge case: This is re-evaluated on every login/signup — a configuration change takes effect on the affected user's *next* login, not immediately, and not retroactively against an already-issued session token (whose role claim is a fixed snapshot until it expires or is refreshed).

**BR-061 — Banned users cannot log in.**
- Business purpose: Give the platform operator an enforcement mechanism against abusive accounts.
- Trigger: A login attempt.
- Conditions: The target account's `isBanned` flag is `true`.
- Required data: The account's `isBanned` flag.
- Calculation: N/A.
- Validation: The ban check runs after credential verification but before any session token is issued.
- Decision logic: Correct credentials AND not banned → issue session. Correct credentials AND banned → reject.
- Status transition: N/A.
- Success behavior: A banned account never receives a new session token, under any circumstance.
- Failure behavior: Rejected with a distinct "account suspended" message, `401 Unauthorized`.
- Exception: None.
- Edge case: This check exists at login time only; it is not separately re-checked on every subsequent request within an already-issued session token's validity window — a user banned mid-session remains able to use their existing token until it naturally expires — see C-04, Section 42.

**BR-062 — API keys are never stored in recoverable form.**
- Business purpose: Limit the damage of a database compromise — even a full database leak should not expose usable API keys.
- Trigger: API key generation or regeneration.
- Conditions: N/A — applies unconditionally to every key generation event.
- Required data: A newly generated high-entropy random value (a fixed prefix plus 24 random bytes, hex-encoded).
- Calculation: A one-way hash is computed over the raw key.
- Validation: N/A.
- Decision logic: N/A — a direct, unconditional operation.
- Status transition: N/A.
- Success behavior: Only the hash is persisted (`User.apiKeyHash`); the raw key is returned to the caller exactly once and never stored anywhere in recoverable form.
- Failure behavior: N/A.
- Exception: Deliberately not the same slower, salted hashing algorithm used for passwords — API keys are already high-entropy random tokens rather than user-chosen low-entropy passwords, so a fast, deterministic hash enabling exact-match lookup is an intentional, documented choice, not an oversight.
- Edge case: Regenerating a key overwrites the previous hash, invalidating the old key immediately — there is no grace period during which both the old and new key work.

### 7.8 Legacy API Error Mapping

**BR-070 — Legacy API translates internal errors to fixed string codes, never passing through raw exception messages.**
- Business purpose: Match the exact response vocabulary of the third-party protocol being mimicked, so existing tooling built against that protocol works unmodified.
- Trigger: A rental-creation failure via the legacy API's `getNumber` action.
- Conditions: The internal rental-creation logic (BR-020) returns one of its defined error conditions.
- Required data: The specific internal error raised by BR-020.
- Calculation: N/A.
- Validation: N/A.
- Decision logic: A fixed mapping table translates each named internal error to its corresponding legacy string code; any internal error not otherwise named falls through to a catch-all code.
- Status transition: N/A.
- Success behavior: N/A (this rule only governs the failure path).
- Failure behavior: Mapping: `MAX_PRICE_EXCEEDED` (unchanged), `NO_BALANCE` (mapped from the internal `NOT_ENOUGH_BALANCE`), `TOO_MANY_ACTIVE_RENTALS` (unchanged), `BAD_SERVICE` (unchanged concept, legacy-protocol name), and a catch-all `NO_NUMBERS` for any other rental-creation failure not otherwise named.
- Exception: The raw internal exception message is never passed through to the legacy-API caller under any circumstance — only these fixed codes are ever returned.
- Edge case: A future new internal rental-creation error type that is not added to this mapping table would fall through to `NO_NUMBERS` by default, potentially obscuring its true cause from a legacy-API caller — a risk to keep in mind if BR-020 is ever extended with a new failure condition.

**BR-071 — Legacy cancel-action failure is swallowed into `ACCESS_READY`.**
- Business purpose: Mirror the third-party protocol's own convention that a non-cancellable rental implies "the code is already available," rather than exposing odoSMS's own internal cancellation-guard error code.
- Trigger: A cancel request via the legacy API's `setStatus` action (status code 8).
- Conditions: The internal cancellation logic (BR-012) rejects the request for any reason.
- Required data: The outcome of the internal cancellation attempt.
- Calculation: N/A.
- Validation: N/A.
- Decision logic: Any rejection from BR-012 (most commonly, the rental already resolved) is translated to `ACCESS_READY`, regardless of the specific internal reason.
- Status transition: N/A.
- Success behavior: N/A (this rule only governs the failure path; a successful cancellation returns `ACCESS_CANCEL`, Section 15.6).
- Failure behavior: `ACCESS_READY` — a single, non-distinguishing code covering every internal rejection reason.
- Exception: This translation is unconditional — there is no internal rejection reason that surfaces differently through the legacy API.
- Edge case: An automation client relying on the legacy API cannot distinguish "already received a code" from "was already cancelled" from "doesn't belong to this API key" — all three collapse to the same `ACCESS_READY` response, by design, matching the third-party protocol's own limited vocabulary.

### 7.9 Referral Logic (Data Model Present, Feature Not Active)

**BR-080 (Not yet enforced in application logic).**
- Business purpose: Reserve the data structures needed for a future referral-reward program without prematurely committing to unapproved commission terms.
- Trigger: Account creation, when a referral code is supplied.
- Conditions: The supplied referral code matches an existing user's `referralCode`.
- Required data: The new account's optionally-supplied referral code, the referring user's id.
- Calculation: N/A — no commission calculation exists in code.
- Validation: An unmatched referral code is not an error — signup still succeeds, simply without a referral link (Section 5.1, REQ-001 edge case).
- Decision logic: Match found → `referredById` set on the new account and a `Referral` row created. No match → signup proceeds with no referral link, no error raised.
- Status transition: N/A.
- Success behavior: The referral relationship is recorded in the data model (Section 13, DB-009) for future use.
- Failure behavior: N/A — there is no failure path; an unmatched code is silently treated as "no referral," not an error.
- Exception: No commission calculation, cap enforcement, attribution-window logic, or payout mechanism exists yet in code, though the underlying data structure and its earnings-total field exist in the schema.
- Edge case: `Clarification Required`: A commission percentage, cap amount, and attribution window were previously discussed as target values for when this feature is built (5%, a $1,000 cap, a 40-day window) but are **not currently enforced anywhere** and must be reconfirmed as approved before Phase 2 implementation begins — they are recorded here only as prior context, not as active business logic.

---

## 8. Complete System Workflow

### 8.1 Registration → Verification → Login → Dashboard

```
Guest fills signup form (email, password, optional referral code)
        │
        ▼
Backend validates input (REQ-001) ──fail──> 400 Bad Request, form shows error
        │ pass
        ▼
Password hashed, User row created (role = user, referralCode generated)
        │
        ▼
[No email verification step exists — TBD, REQ-007]
        │
        ▼
Session token issued, returned as httpOnly cookie
        │
        ▼
Redirect to /dashboard — user is immediately logged in post-signup
```

Login follows the same shape from the "Session token issued" step, entered via credential submission instead of registration, with the ban check (REQ-006) inserted before token issuance.

### 8.2 Rent a Number (Core Operation, End to End)

```
User on /dashboard selects a service, submits rent request
        │
        ▼
Backend runs BR-020's 5-step validation, in order
        │
        ├─ fail at any step ──> distinct error returned, no rental created
        │
        ▼ all pass
Rental row created: status = WAITING, cost = service retail price
        │
        ▼
Rental scheduled into the polling queue (first poll ~3s later)
        │
        ▼
   ┌─────────────── polling loop (~every 3s) ───────────────┐
   │                                                          │
   │  Check: has expiresAt passed?                            │
   │     yes → status = EXPIRED, no charge, loop ends          │
   │     no  → poll active provider for a code                 │
   │             code present? ──no──> loop continues           │
   │                    │ yes                                   │
   │                    ▼                                       │
   │        status = RECEIVED, balance charged (BR-001),        │
   │        ledger entry created, loop ends                     │
   └──────────────────────────────────────────────────────────┘
        │
        ▼
Frontend dashboard (polling its own API every 3s) reflects the
final status and, if RECEIVED, displays the code to the user
```

A user-initiated cancel (REQ-017) can end the loop early from `WAITING`, provided it is not resolved yet (BR-012).

### 8.3 Wallet Deposit

```
User requests a deposit amount (≥ $1.00) on /wallet
        │
        ▼
PendingDeposit created (status = WAITING), payment gateway invoice created
        │
        ▼
User is shown the crypto payment address/amount/currency, sends funds externally
        │
        ▼
[Time passes — outside odoSMS's control]
        │
        ▼
Payment gateway calls the deposit webhook with a signed status update
        │
        ▼
Signature verified ──invalid──> 401, request rejected outright
        │ valid
        ▼
Payment id known? ──no──> silently ignored (no-op)
        │ yes
        ▼
Already FINISHED? ──yes──> silently ignored (idempotency, no-op)
        │ no
        ▼
Status === finished? ──no──> PendingDeposit status field updated only
        │ yes
        ▼
Atomic: balance credited, DEPOSIT ledger row created, PendingDeposit → FINISHED
```

### 8.4 Wallet Transfer

```
Sender submits recipient email + amount on /wallet
        │
        ▼
Check (a): sender.transfersEnabled === true?  ──no──> TRANSFERS_DISABLED
        │ yes
        ▼
Check (b): recipient email ≠ sender email (case-insensitive)? ──no──> CANNOT_TRANSFER_TO_SELF
        │ yes
        ▼
Check (c): sender balance ≥ amount? ──no──> NOT_ENOUGH_BALANCE
        │ yes
        ▼
Check (d): recipient account exists? ──no──> 404 Not Found
        │ yes
        ▼
Atomic: sender debited, recipient credited, TRANSFER_OUT + TRANSFER_IN ledger rows created
```

### 8.5 Admin Adjust User

```
Admin submits balance delta and/or ban flag and/or new rental limit for a target user
        │
        ▼
User exists? ──no──> 404 Not Found
        │ yes
        ▼
Apply requested field changes to the User row
        │
        ▼
Write AdminAuditLog row (admin id, action, target, payload)
        │
        ▼
Balance delta included? ──yes──> also write ADMIN_ADJUSTMENT ledger row
        │ no
        ▼
Return updated user
```

### 8.6 Admin Create/Update Service

```
Admin submits new service details (create) or field changes (update)
        │
   [Create]                                    [Update]
        │                                            │
        ▼                                            ▼
Active provider account exists? ──no──> 404   Service exists? ──no──> 404
        │ yes                                        │ yes
        ▼                                            ▼
Service code unique? ──no──> 409 Conflict     Apply field changes (price/
        │ yes                                  active status/multi-SMS flag)
        ▼                                            │
Service row created + ProviderServiceMap row          ▼
created against the current lowest-priority          Return updated service
active provider (BR-051)
        │
        ▼
Return created service
```

### 8.7 Logout

```
User triggers logout
        │
        ▼
Frontend clears the session cookie
        │
        ▼
[No backend session-invalidation occurs — the underlying token remains
 cryptographically valid until its natural expiry even after this point]
```
`Clarification Required (C-07)`: confirm whether server-side token revocation is required, or cookie-clearing is the approved behavior for this release.

### 8.8 Notification Workflow (As Currently Implemented — Partial)

```
Rental polling job detects a received code
        │
        ▼
"Code received" event published to the internal event bus
        │
        ▼
Mobile-backend-for-frontend service consumes the event
        │
        ▼
[No real push notification is sent — the consumer currently only logs the
 event; no FCM/APNs call exists yet]
```
See Section 23 for full detail and C-17 (Section 42).

### 8.9 Reporting Workflow

No dedicated scheduled/exportable reporting workflow exists beyond the live Admin Overview snapshot (REQ-050) and the read-only Admin Payments feed (REQ-054), both of which are on-demand, not scheduled. `Clarification Required (C-08)`: if scheduled/exportable reporting is a requirement, it must be raised as a new approved requirement.

---

## 9. System Architecture

### 9.1 Component Overview

```
                         ┌─────────────────────┐
                         │   Public Internet     │
                         └──────────┬────────────┘
                                    │
              ┌─────────────────────┼─────────────────────┐
              ▼                     ▼                     ▼
     ┌────────────────┐   ┌──────────────────┐   ┌──────────────────┐
     │   Frontend       │   │     Backend       │   │  Mobile Backend-  │
     │  (Next.js, one   │──▶│     (NestJS)       │◀──│  for-Frontend      │
     │  app, 3 route     │   │  session API +     │   │  (push-event        │
     │  groups: public,  │   │  legacy API        │   │  consumer)          │
     │  client, admin)   │   └─────────┬──────────┘   └─────────┬──────────┘
     └────────────────┘             │                          │
                                    ▼                          │
                    ┌───────────────┼───────────────┐          │
                    ▼               ▼               ▼          │
            ┌──────────────┐ ┌────────────┐ ┌──────────────┐   │
            │  PostgreSQL   │ │   Redis     │ │  RabbitMQ     │◀──┘
            │  (system of   │ │  (job queue,│ │  (domain       │
            │   record)     │ │  rental      │ │  events,        │
            │               │ │  polling)    │ │  "code received")│
            └──────────────┘ └────────────┘ └──────────────┘
                                    │
                                    ▼
                         ┌────────────────────┐
                         │  Wholesale SMS       │
                         │  Provider (external)  │
                         └────────────────────┘
                                    
                         ┌────────────────────┐
                         │  Crypto Payment       │
                         │  Gateway (external)   │
                         └────────────────────┘
```

### 9.2 Component Responsibilities

| Component | Responsibility |
|---|---|
| Frontend | Single Next.js application, three route groups (public/client/admin — Section 11) covering the marketing site, client dashboard, and admin dashboard. Presentation and session-management only; every authorization decision it makes is UX convenience, not the security boundary. |
| Backend | Owns all business logic, the database, and both API surfaces (session API, legacy API). Modular-monolith structure (Section 12). |
| Mobile Backend-for-Frontend | A small separate service that consumes the "code received" domain event for eventual mobile push delivery (Section 23). Not a mobile app itself — there is no native mobile client yet (out of scope, Section 2). |
| PostgreSQL | The system of record for all users, balances, rentals, transactions, services, provider accounts, and the admin audit log (Section 13). |
| Redis | Backs the job queue used exclusively for the rental-status-polling background job. Not used as a cache anywhere currently. |
| RabbitMQ | Carries the one domain event that exists today ("code received") from the backend to the mobile backend-for-frontend. A deliberately separate tool from Redis's job-queue role — a scheduled/delayed background task (polling) and a fan-out domain event (notification trigger) are different problems, solved with different tools. |
| Wholesale SMS Provider | External, third-party. Supplies the actual phone numbers and delivers verification codes. Accessed only through the Provider Abstraction Layer (Section 12, Section 24) — no other part of the system talks to it directly. |
| Crypto Payment Gateway | External, third-party. Handles actual payment settlement for wallet deposits; calls back into the backend via a signed webhook (Section 24). |

### 9.3 Why a Modular Monolith (Not Microservices)

The backend is a single deployable process containing distinct internal modules (Section 12), not a set of independently deployed services. This is a deliberate choice matched to current team size and traffic — introducing network boundaries between, say, the rentals module and the wallet module would add operational complexity (service discovery, distributed transactions for what is currently a single-database atomic operation) without a corresponding benefit at this scale. `Recommendation` (Section 43): revisit only if a specific module's load profile genuinely diverges from the rest of the system.

### 9.4 Why One Frontend App, Not Three

The frontend serves three distinct audiences (public visitors, authenticated users, admins) from **one** Next.js application using role-based route groups, rather than three separately deployed frontend applications. This was a deliberate architectural decision, driven by: shared authentication state (one session mechanism, not three to keep in sync), a shared design system, and avoiding duplicated build/deploy pipelines for what is functionally one product. Each route group is still isolated at the file-system level (Section 11), so this does not create tangled cross-audience code.

### 9.5 Why RabbitMQ AND Redis (Not Just One)

Redis's job queue is used for a **scheduled, repeating, per-rental task** (poll this specific rental again in 3 seconds) — a delayed-job problem. RabbitMQ's event exchange is used for a **fan-out notification trigger** (something happened, tell any interested consumer) — a pub/sub problem. These are architecturally different problems; collapsing them into one tool would force one of the two use cases into an awkward fit.

### 9.6 Auth Flow Architecture Summary

See Section 16 for full detail. In outline: the frontend never lets client-side JavaScript touch the session token (stored in an httpOnly cookie); the frontend's own server-side code forwards it to the backend; the backend independently re-verifies it on every protected request — this is the only real authorization boundary in the system (NFR-003).

### 9.7 External Dependencies

| Dependency | Purpose | Criticality |
|---|---|---|
| Wholesale SMS Provider | Source of rentable phone numbers and received codes | Critical — no rentals can be fulfilled without it |
| Crypto Payment Gateway | Deposit processing | Critical — no wallet funding without it |
| PostgreSQL | System of record | Critical |
| Redis | Rental polling queue | Important — an outage stalls polling (rentals would simply expire, not lose money, per BR-002) |
| RabbitMQ | Notification event trigger | Low criticality currently, since no real push send is implemented yet (Section 23) |

### 9.8 Current Deployment Topology

Local, containerized, single-machine development only — no staging or production infrastructure is provisioned as of this document (Section 32).

---

## 10. Technical Stack

Every technology below is actually in use in the implemented system — nothing is listed as mandatory that the project does not already depend on.

| Layer | Technology |
|---|---|
| Backend framework | NestJS (Node.js, TypeScript) |
| Backend language | TypeScript |
| ORM | Prisma |
| Database | PostgreSQL |
| Job queue | BullMQ, backed by Redis |
| Event bus | RabbitMQ (topic exchange) |
| Auth libraries | Passport (JWT strategy), a dedicated password-hashing library (argon2) |
| Validation | class-validator / class-transformer |
| Rate limiting | A NestJS throttler module |
| Security headers | Helmet |
| API documentation tooling | Swagger/OpenAPI generation |
| Frontend framework | Next.js (App Router), React |
| Frontend language | TypeScript |
| Styling | Tailwind CSS |
| Edge-runtime JWT verification | `jose` (frontend route-gating only) |
| Mobile backend-for-frontend | Express.js (Node.js, TypeScript) |
| Containerization | Docker, Docker Compose (local development) |
| Testing (backend) | Jest, ts-jest |
| Payment gateway integration | A third-party crypto payment gateway (Section 24) |
| Wholesale SMS provider integration | A third-party wholesale number provider, accessed via the Provider Abstraction Layer (Section 9, Section 24) |

No frontend component library, no client-side state-management library, no APM/observability vendor, and no CI/CD platform are currently integrated — each of these is either explicitly out of scope or a documented gap (Sections 33–34).

---

## 11. Frontend Documentation

### 11.1 Framework & Structure

Next.js (App Router), a single application with three route groups mapping to the three audiences (Section 4):

```
frontend/
  app/
    (public)/    — no-auth marketing + auth entry pages
    (client)/    — authenticated user dashboard pages
    (admin)/     — authenticated admin-only pages
    api/         — Route Handlers (same-origin backend-for-frontend layer)
  components/
    admin/       — admin-screen interactive components
  lib/
    (session-forwarding helper — calls the backend, attaching the session token)
  (route-gating middleware, edge-runtime)
```

### 11.2 Pages

See Section 17 for the full per-screen inventory (name, purpose, components, states). Section 18 and Section 19 cover the admin and client dashboards in full detail respectively.

### 11.3 Layout

A single shared visual language (dark theme) spans all three route groups — there is no separate visual identity per audience, consistent with the "one app" decision (Section 9.4).

### 11.4 Routing

Standard Next.js file-system routing via the three route groups. No routes exist outside `(public)`, `(client)`, `(admin)`, and the `api/` Route Handler group.

### 11.5 State Management

No dedicated state-management library. Each page is a Server Component that fetches its own initial data server-side, passing it as a prop into a Client Component that owns that screen's interactive behavior (forms, polling, optimistic UI). React's built-in hooks are sufficient for the current scope.

### 11.6 API Integration

Two integration paths:
1. **Server Components / Route Handlers** call the backend server-side, forwarding the session cookie as an authorization header — the browser itself never calls the backend directly for authenticated data.
2. **Route Handlers specifically** exist for flows that must originate from the browser (e.g. setting the httpOnly cookie on login/signup — only a Route Handler, not a Server Component, can set a response cookie).

### 11.7 Form Handling & Validation

Forms submit to the frontend's own Route Handlers, which forward to the backend. Client-side validation (where present) is a UX convenience only — the backend's own validation (Section 21) is the actual enforcement layer; a form submission is never trusted client-side alone.

### 11.8 Error Handling (Frontend)

Each interactive component reads the response body's error message and displays it inline near the relevant form field or as a page-level alert. There is no single shared error-display component standardized across every screen — see Section 22 and the related open item C-22 (Section 42).

### 11.9 Loading / Empty States

- The live rental table and wallet history render an explicit empty state (e.g. "no active rentals yet") rather than a blank area when the underlying list is empty.
- Screens fetching data server-side (Section 11.6) generally do not need a client-side loading spinner for their initial render, since the first render already has real data.

### 11.10 Responsive Behavior

Tailwind's responsive utility breakpoints are used throughout; mobile-first patterns on the public marketing pages and the dashboard.

### 11.11 Authentication Handling

The session token lives only in an httpOnly cookie — never in browser storage, never readable by client-side JavaScript. Route-gating middleware (edge runtime) verifies the token before a protected page renders, to redirect unauthenticated/wrong-role visitors early (REQ-071, REQ-072) — this is UX only, not the actual security boundary (Section 16).

### 11.12 Permission Handling

Client Components that need to render conditionally by role (e.g. "show the admin nav link") receive that information from the server-fetched profile data (REQ-003), not by decoding the session token client-side.

---

## 12. Backend Documentation

### 12.1 Architecture

Modular monolith (Section 9.3). NestJS's dependency-injection container is used conventionally throughout, with one deliberate abstraction: a Provider Router component is injected wherever code needs to talk to "the active wholesale SMS provider," internally resolving to a concrete provider adapter — no other part of the codebase imports a concrete provider adapter directly (Section 24).

### 12.2 Modules

| Module | Responsibility |
|---|---|
| Auth | Signup, login, session token issuance/refresh, API key generation, all authentication/authorization guards |
| Rentals | Rental creation/cancellation, the rental-status polling background job |
| Wallet | Balance, deposit (payment gateway integration), transfer, transaction ledger |
| Services | Public service-catalog read endpoint |
| Admin | All admin-only controllers/services (overview, users, services, providers, payments) plus the audit-logging service |
| Provider | The provider abstraction interface, concrete adapters, and the routing component that selects the active one |
| Events | Domain-event publishing (RabbitMQ connection lifecycle, "code received" event) |
| Queue | Job-queue registration shared by the rentals module's polling processor |
| Legacy API | The `sms-activate`-compatible action-dispatch endpoint |
| Push Devices | Device-token registration endpoint (data-model only — no actual push send is implemented, Section 23) |
| Webhooks | A generic per-user webhook-URL entity — table exists, feature unused (no code path ever calls a registered URL) |
| Prisma | The database-client service, with its own connection lifecycle hooks |
| Common | Shared decorator/filter scaffolding — currently empty; no custom decorator or exception filter has been added yet (Section 22) |

### 12.3 Controllers, Services, Repositories

Every feature module follows the same internal shape: a controller (HTTP concerns — guards, request binding, status codes, no business logic), a service (all business rules, the only layer that talks to the database), and a data-transfer-object folder (request-body validation rules). There is no separate repository layer beyond Prisma itself — Prisma's client is used directly inside each service.

### 12.4 Middleware, Guards

- A global validation pipe runs on every session-API request, rejecting any undeclared field rather than silently dropping it (Section 21).
- Security headers middleware applies globally.
- Two independent authentication guards exist: one verifying a session token (used by the session API), one verifying an API key (used only by the legacy API) — they are never combined on the same route (RES-006).
- A role guard enforces admin-only access on every admin controller (RES-001).

### 12.5 Authentication & Authorization (Backend Implementation)

See Section 16 for full detail.

### 12.6 Validation

`class-validator` decorators on every request-body shape a client can submit; the global validation pipe's strict mode means an undeclared field is a hard rejection, not a silent pass-through — every new endpoint must declare its complete accepted shape.

### 12.7 Exception Handling

No custom global exception filter is currently registered (the relevant scaffolding directory exists but is empty). Error handling relies on the framework's built-in exception system: services throw typed HTTP-error objects with a message string; the framework converts these into a standard JSON error shape. An uncaught, non-HTTP error falls through to a generic server-error response with no internal detail leaked to the client (Section 22).

### 12.8 Logging

Built-in framework logger only, console output — no structured/JSON logging, no external log-aggregation integration (Section 34).

### 12.9 Background Jobs / Queue Processing

The rental-status-polling job is the sole background job in the system: a self-re-enqueuing job per `WAITING` rental, checked approximately every 3 seconds (BR-013), backed by the job queue described in Section 9.

### 12.10 API Structure

Two surfaces: the session API (JWT-authenticated, whitelisted-DTO-validated, conventional REST shape) and the legacy API (API-key-authenticated, single endpoint with an action-dispatch parameter, plain-text response bodies matching a third-party protocol's convention). Full detail in Section 15.

---

## 13. Database Design

Every table below is documented with its purpose, fields, keys, constraints, and relationships. Money fields are always stored as integer cents (NFR-004).

**DB-001 — `users`**
- Purpose: Every account — the identity, balance, and role-derivation source for the whole system.
- Fields: `id` (PK), `email` (unique), `passwordHash`, `balanceCents` (default 0), `apiKeyHash` (unique, nullable), `rentalLimit` (default 20), `referralCode` (unique), `referredById` (FK to `users.id`, nullable, self-relation), `transfersEnabled` (default false), `isBanned` (default false), `createdAt`.
- Primary key: `id`.
- Foreign keys: `referredById → users.id` (self-relation, nullable).
- Unique fields: `email`, `apiKeyHash`, `referralCode`.
- Nullable fields: `apiKeyHash`, `referredById`.
- Default values: `balanceCents = 0`, `rentalLimit = 20`, `transfersEnabled = false`, `isBanned = false`.
- Indexes: primary key; unique indexes implicit from the unique fields above.
- Constraints: `email`, `apiKeyHash`, `referralCode` each unique.
- Note: there is no persisted `role` column — role is always derived at login (BR-060).

**DB-002 — `services`**
- Purpose: The rentable service catalog.
- Fields: `id` (PK), `name`, `code` (unique), `basePriceCents`, `isActive` (default true), `multipleSms` (default false), `rentMinutes` (default value defining the rental window), `createdAt`.
- Primary key: `id`.
- Unique fields: `code`.
- Default values: `isActive = true`, `multipleSms = false`.
- Indexes: primary key; unique index on `code`.

**DB-003 — `provider_accounts`**
- Purpose: Configured wholesale provider accounts.
- Fields: `id` (PK), `providerName` (unique), `liveBalanceCents`, `priority`, `isActive` (default false).
- Primary key: `id`.
- Unique fields: `providerName`.
- Default values: `isActive = false`.

**DB-004 — `provider_service_map`**
- Purpose: Junction table linking a service to a provider account with the provider's own native service code and wholesale cost.
- Fields: `id` (PK), `serviceId` (FK), `providerAccountId` (FK), `providerServiceCode`, `providerCostCents`.
- Primary key: `id`.
- Foreign keys: `serviceId → services.id`, `providerAccountId → provider_accounts.id`.
- Constraints: composite unique key on (`serviceId`, `providerAccountId`) — this is a structural constraint the rental-creation business logic depends on (BR-031) to look up exactly one mapping row; it must never be relaxed.

**DB-005 — `rentals`**
- Purpose: Every rental, its lifecycle status, and cost.
- Fields: `id` (PK), `userId` (FK), `serviceId` (FK), `providerAccountId` (FK), `phoneNumber`, `status` (`WAITING`/`RECEIVED`/`CANCELLED`/`EXPIRED`/`FINISHED`), `costCents`, `expiresAt`, `createdAt`.
- Primary key: `id`.
- Foreign keys: `userId → users.id`, `serviceId → services.id`, `providerAccountId → provider_accounts.id`.
- Indexes: composite index on (`userId`, `status`) — supports the concurrency-limit count query and per-user rental listing.

**DB-006 — `sms_codes`**
- Purpose: Received codes for a rental — a rental can accumulate more than one for multi-SMS services.
- Fields: `id` (PK), `rentalId` (FK), `code`, `receivedAt`.
- Primary key: `id`.
- Foreign keys: `rentalId → rentals.id`.
- Note: the rentals-listing requirement (REQ-016) surfaces only the latest code, though all are stored.

**DB-007 — `transactions`**
- Purpose: The append-only financial ledger (BR-040).
- Fields: `id` (PK), `userId` (FK), `type` (`DEPOSIT`/`TRANSFER_IN`/`TRANSFER_OUT`/`RENTAL_CHARGE`/`RENTAL_REFUND`/`REFERRAL_COMMISSION`/`ADMIN_ADJUSTMENT`), `amountCents` (signed), `balanceAfterCents`, `meta` (JSON, e.g. counterparty email on a transfer), `createdAt`.
- Primary key: `id`.
- Foreign keys: `userId → users.id`.
- Indexes: composite index on (`userId`, `createdAt`) — supports the wallet-history query.
- Constraint (application-level, not a database constraint): no code path ever issues an `UPDATE` or `DELETE` against this table.

**DB-008 — `pending_deposits`**
- Purpose: Tracks an initiated-but-not-yet-confirmed crypto deposit.
- Fields: `id` (PK), `userId` (FK), `gatewayPaymentId` (unique), `status` (`WAITING`/`CONFIRMING`/`FINISHED`/`FAILED`/`EXPIRED`), `amountCents`, `createdAt`.
- Primary key: `id`.
- Foreign keys: `userId → users.id`.
- Unique fields: `gatewayPaymentId`.

**DB-009 — `referrals`**
- Purpose: Referral relationship and (currently unused) earnings total (BR-080).
- Fields: `id` (PK), `referrerId` (FK), `referredId` (FK, unique), `totalEarnedCents` (default 0).
- Primary key: `id`.
- Foreign keys: `referrerId → users.id`, `referredId → users.id`.
- Unique fields: `referredId` — a user can only be the "referred" party once.

**DB-010 — `webhooks`**
- Purpose: A per-user webhook URL entity. Table exists, feature unused (Section 23).
- Fields: `id` (PK), `userId` (FK), `url`.

**DB-011 — `push_devices`**
- Purpose: Registered device tokens for eventual push delivery. Table exists, feature not yet functional (Section 23).
- Fields: `id` (PK), `userId` (FK), `deviceToken` (unique), `platform`.

**DB-012 — `admin_audit_log`**
- Purpose: Immutable record of every state-changing admin action (BR-050, BR-051).
- Fields: `id` (PK), `adminId` (plain string, not a foreign key), `action`, `target` (plain string, not a foreign key), `meta` (JSON), `createdAt`.
- Primary key: `id`.
- Note: `adminId`/`target` are deliberately plain strings, not foreign keys — an audit record must remain readable even if the referenced admin account or target entity is later removed.

### 13.1 Design Decisions

- **Money is always integer cents**, never a float, in every layer (NFR-004).
- **The ledger is append-only** — this is enforced by convention/code discipline, not a database-level immutability constraint.
- **No cascading delete rules** are defined anywhere in the schema. `Clarification Required`: this means account deletion (e.g. for a data-privacy request) has no defined behavior for a user's related rentals/transactions/etc. — not addressed by the current schema.
- **The composite unique key on `provider_service_map`** (Section DB-004) is a structural constraint the business logic depends on, not an incidental one.

---

## 14. ERD

### 14.1 Relationships

| Relationship | Cardinality | Notes |
|---|---|---|
| `users` → `rentals` | One-to-Many | A user has many rentals; a rental belongs to exactly one user. |
| `users` → `transactions` | One-to-Many | Append-only ledger per user. |
| `users` → `users` (self, `referredById`) | One-to-Many | A user may be referred by at most one other user; a user may refer many. |
| `users` → `referrals` (as referrer) | One-to-Many | One referrer can have many referral rows. |
| `users` → `referrals` (as referred) | One-to-One | A user can only be the "referred" party once (unique constraint). |
| `services` → `rentals` | One-to-Many | A service can be rented many times. |
| `services` ↔ `provider_accounts` (via `provider_service_map`) | Many-to-Many | A service may in principle map to multiple providers; a provider serves multiple services. Exactly one mapping per (service, provider) pair. |
| `provider_accounts` → `rentals` | One-to-Many | Every rental records which provider fulfilled it. |
| `rentals` → `sms_codes` | One-to-Many | A rental can accumulate multiple codes (multi-SMS services). |
| `users` → `pending_deposits` | One-to-Many | |
| `users` → `webhooks` | One-to-Many | Table exists, unused feature. |
| `users` → `push_devices` | One-to-Many | Table exists, unused feature. |
| `admin_audit_log` → (no foreign key) | — | Deliberately not a formal relationship (Section 13). |

### 14.2 Structured Entity Diagram

```
users ||--o{ rentals : "has"
users ||--o{ transactions : "has"
users ||--o{ pending_deposits : "has"
users ||--o{ webhooks : "has"
users ||--o{ push_devices : "has"
users ||--o{ users : "referred (self-relation)"
users ||--o{ referrals : "referrer"
users ||--|| referrals : "referred (unique)"

services ||--o{ rentals : "fulfills"
services ||--o{ provider_service_map : "mapped via"

provider_accounts ||--o{ rentals : "fulfilled by"
provider_accounts ||--o{ provider_service_map : "mapped via"

rentals ||--o{ sms_codes : "receives"
```

### 14.3 Referential Integrity Notes

- No cascading delete rules are defined anywhere in the schema.
- `provider_service_map`'s composite unique key (`serviceId`, `providerAccountId`) is the mechanism rental creation relies on to look up exactly one mapping row — removing it would allow ambiguous provider selection.

---

## 15. API Documentation

Two API surfaces exist. **Session API** — token-authenticated (bearer/cookie), used by the frontend and any session-based integration. **Legacy API** — API-key query-parameter-authenticated, `sms-activate`-compatible, single endpoint with an action dispatcher. Every session-API request body is validated by a global, strict validation pipe — any field not declared on its DTO is rejected (`400`), not silently dropped.

Every entry below documents, in order: Method, Endpoint, Purpose, Authentication, Authorization, Request Parameters, Request Body, Headers, Validation, Success Response, HTTP Status (success), Error Response, HTTP Status (error), Business Rule, Database Interaction, Edge Cases. A field reads `None` where the endpoint genuinely has nothing to document there (e.g. a `GET` endpoint has no request body).

### 15.1 Auth Endpoints

**API-001**
- Method: `POST`
- Endpoint: `/auth/signup`
- Purpose: Create a new account (REQ-001).
- Authentication: None.
- Authorization: None.
- Request Parameters: None.
- Request Body: `{ email (valid email), password (min 8 chars), referralCode? }`.
- Headers: Standard JSON content-type header.
- Validation: Email format; password minimum 8 characters (Section 21).
- Success Response: `{ accessToken, user: { id, email, role } }`.
- HTTP Status (success): `201 Created`.
- Error Response: Conflict message (email already registered); field-specific validation message.
- HTTP Status (error): `409 Conflict`; `400 Bad Request`.
- Business Rule: None beyond REQ-001 itself.
- Database Interaction: Insert into `users` (DB-001).
- Edge Cases: An unmatched `referralCode` — signup still succeeds, no error (BR-080).

**API-002**
- Method: `POST`
- Endpoint: `/auth/login`
- Purpose: Authenticate an existing account and issue a session (REQ-002).
- Authentication: None.
- Authorization: None.
- Request Parameters: None.
- Request Body: `{ email, password }`.
- Headers: Standard JSON content-type header.
- Validation: Both fields required.
- Success Response: Same shape as API-001.
- HTTP Status (success): `200 OK`.
- Error Response: "Invalid email or password" (identical for unknown email and wrong password, deliberately); a distinct "account suspended" message for a banned account.
- HTTP Status (error): `401 Unauthorized`.
- Business Rule: BR-060 (role derivation), BR-061 (ban check).
- Database Interaction: Read `users`.
- Edge Cases: A login attempt immediately after an admin ban is applied — rejected (REQ-006 edge case).

**API-003**
- Method: `GET`
- Endpoint: `/auth/me`
- Purpose: Retrieve the caller's own profile (REQ-003).
- Authentication: Session token required.
- Authorization: The caller may only ever retrieve their own data (RES-002).
- Request Parameters: None.
- Request Body: None.
- Headers: Authorization header carrying the session token.
- Validation: None (read-only).
- Success Response: `{ id, email, balanceCents, role, rentalLimit, referralCode }`.
- HTTP Status (success): `200 OK`.
- Error Response: Standard unauthorized message.
- HTTP Status (error): `401 Unauthorized`.
- Business Rule: None.
- Database Interaction: Read `users`.
- Edge Cases: None beyond standard auth failure.

**API-004**
- Method: `POST`
- Endpoint: `/auth/refresh`
- Purpose: Re-issue a session token before it expires (REQ-004).
- Authentication: Session token required, must still be valid.
- Authorization: N/A.
- Request Parameters: None.
- Request Body: None.
- Headers: Authorization header carrying the current session token.
- Validation: Full signature/expiry verification, identical to any protected-route check.
- Success Response: `{ accessToken, user }` (new token, fresh 7-day expiry).
- HTTP Status (success): `200 OK`.
- Error Response: Standard unauthorized message.
- HTTP Status (error): `401 Unauthorized`.
- Business Rule: None (see C-11 on the sliding-session model).
- Database Interaction: Read `users`.
- Edge Cases: A token refreshed one second before its own expiry succeeds; one second after, it does not — no grace window exists.

**API-005**
- Method: `POST`
- Endpoint: `/auth/api-key/regenerate`
- Purpose: Generate or replace the caller's legacy-API key (REQ-005).
- Authentication: Session token required.
- Authorization: The caller may only ever regenerate their own key.
- Request Parameters: None.
- Request Body: None.
- Headers: Authorization header carrying the session token.
- Validation: None.
- Success Response: `{ apiKey }` — the only time the raw key is ever returned; only its hash persists (BR-062).
- HTTP Status (success): `200 OK`.
- Error Response: Standard unauthorized message.
- HTTP Status (error): `401 Unauthorized`.
- Business Rule: BR-062.
- Database Interaction: Update `users.apiKeyHash`.
- Edge Cases: Regenerating while an in-flight legacy-API request using the old key is still executing — that in-flight request is unaffected; the next request with the old key fails.

### 15.2 Rental Endpoints

**API-010**
- Method: `POST`
- Endpoint: `/rentals`
- Purpose: Rent a phone number for a service (REQ-010).
- Authentication: Session token required.
- Authorization: The caller rents on their own account only.
- Request Parameters: None.
- Request Body: `{ serviceCode, areaCode?, carrier?, maxPriceCents? (int > 0) }`.
- Headers: Authorization header carrying the session token.
- Validation: Per BR-020's five-step sequence.
- Success Response: `{ id, serviceName, phoneNumber, code: null, status: WAITING, costCents, expiresAt }`.
- HTTP Status (success): `201 Created`.
- Error Response: "Unknown or inactive service" · `MAX_PRICE_EXCEEDED` · `NOT_ENOUGH_BALANCE` · `TOO_MANY_ACTIVE_RENTALS` · "Service not available from the active provider."
- HTTP Status (error): `404`; `400`; `400`; `400`; `404` (respectively, matching BR-020's order).
- Business Rule: BR-020, BR-021, BR-031.
- Database Interaction: Read `services`, `provider_service_map`, `users`; insert into `rentals`.
- Edge Cases: Two rental requests submitted back-to-back that would both individually pass the concurrency check but not together (REQ-010 edge case).

**API-011**
- Method: `GET`
- Endpoint: `/rentals`
- Purpose: List the caller's own rentals (REQ-016).
- Authentication: Session token required.
- Authorization: Scoped to the caller's own rentals only (RES-002).
- Request Parameters: None.
- Request Body: None.
- Headers: Authorization header carrying the session token.
- Validation: None (read-only).
- Success Response: Array of up to 50 rentals (most recent first), each `{ id, serviceName, phoneNumber, code, status, costCents, expiresAt }`.
- HTTP Status (success): `200 OK`.
- Error Response: Standard unauthorized message.
- HTTP Status (error): `401 Unauthorized`.
- Business Rule: None.
- Database Interaction: Read `rentals`, `sms_codes`.
- Edge Cases: A rental with multiple received codes — only the latest is surfaced (REQ-016 edge case).

**API-012**
- Method: `POST`
- Endpoint: `/rentals/:id/cancel`
- Purpose: Cancel a `WAITING` rental (REQ-017).
- Authentication: Session token required.
- Authorization: The caller may only cancel their own rental (RES-002).
- Request Parameters: `id` (path parameter, rental id).
- Request Body: None.
- Headers: Authorization header carrying the session token.
- Validation: BR-012 (ownership + `WAITING` status).
- Success Response: `{ success: true }`.
- HTTP Status (success): `201`.
- Error Response: "Rental not found" (wrong owner or nonexistent id); `ACCESS_READY` (not `WAITING`).
- HTTP Status (error): `404`; `400`.
- Business Rule: BR-012.
- Database Interaction: Update `rentals.status`.
- Edge Cases: A cancel request arriving in the same moment a code is received by the polling job (REQ-017 edge case).

### 15.3 Wallet Endpoints

**API-023**
- Method: `GET`
- Endpoint: `/wallet`
- Purpose: View balance and recent transaction history (REQ-030).
- Authentication: Session token required.
- Authorization: Scoped to the caller's own wallet only (RES-002).
- Request Parameters: None.
- Request Body: None.
- Headers: Authorization header carrying the session token.
- Validation: None (read-only).
- Success Response: `{ balanceCents, transactions: [...] }` (20 most recent).
- HTTP Status (success): `200 OK`.
- Error Response: Standard unauthorized message.
- HTTP Status (error): `401 Unauthorized`.
- Business Rule: None.
- Database Interaction: Read `users`, `transactions`.
- Edge Cases: A user with more than 20 historical transactions — only the most recent 20 returned (C-09).

**API-020**
- Method: `POST`
- Endpoint: `/wallet/deposit`
- Purpose: Initiate a crypto deposit (REQ-031).
- Authentication: Session token required.
- Authorization: The caller deposits to their own wallet only.
- Request Parameters: None.
- Request Body: `{ amountCents (int, minimum 100) }`.
- Headers: Authorization header carrying the session token.
- Validation: `amountCents >= 100`.
- Success Response: `{ gatewayPaymentId, payAddress, payAmount, payCurrency }`.
- HTTP Status (success): `201 Created`.
- Error Response: Field-specific validation message (amount below minimum).
- HTTP Status (error): `400 Bad Request`.
- Business Rule: BR-041 (a)–(b).
- Database Interaction: Insert into `pending_deposits`.
- Edge Cases: A user initiates a deposit and never sends funds — no automatic expiry/cleanup of the stale pending deposit currently exists (C-16).

**API-021**
- Method: `POST`
- Endpoint: `/wallet/deposit/webhook`
- Purpose: Receive the payment gateway's deposit-status callback (REQ-032, REQ-033).
- Authentication: None (gateway-to-server call).
- Authorization: Authenticated instead by HMAC signature verification over the raw request body.
- Request Parameters: None.
- Request Body: Gateway-defined payload (payment id, status, confirmed amount).
- Headers: A signature header (e.g. an HMAC signature field) required.
- Validation: HMAC signature must verify against the exact raw request bytes.
- Success Response: No meaningful body — side effect only; a silent no-op for an unknown/already-finished/non-finished payload (BR-041).
- HTTP Status (success): `201`.
- Error Response: Rejected outright for an invalid/missing signature.
- HTTP Status (error): `401 Unauthorized`.
- Business Rule: BR-041.
- Database Interaction: Update `pending_deposits`, `users.balanceCents`; insert into `transactions`.
- Edge Cases: Two webhook deliveries arriving concurrently for the same deposit (BR-041 edge case).

**API-022**
- Method: `POST`
- Endpoint: `/wallet/transfer`
- Purpose: Transfer balance to another user (REQ-034).
- Authentication: Session token required.
- Authorization: The caller transfers from their own balance only.
- Request Parameters: None.
- Request Body: `{ toEmail (valid email), amountCents (int >= 1) }`.
- Headers: Authorization header carrying the session token.
- Validation: Per BR-042's four-step sequence.
- Success Response: `{ success: true }`.
- HTTP Status (success): `201`.
- Error Response: `TRANSFERS_DISABLED` · `CANNOT_TRANSFER_TO_SELF` · `NOT_ENOUGH_BALANCE` · "Recipient not found."
- HTTP Status (error): `400`; `400`; `400`; `404` (respectively, matching BR-042's order).
- Business Rule: BR-042, BR-043.
- Database Interaction: Update two `users` rows; insert two `transactions` rows.
- Edge Cases: Recipient email matches case-insensitively but differs in letter case from the sender's own (REQ-034 edge case).

### 15.4 Services Endpoint

**API-030**
- Method: `GET`
- Endpoint: `/services`
- Purpose: Publicly list active services and prices (REQ-040).
- Authentication: None (public).
- Authorization: None.
- Request Parameters: None.
- Request Body: None.
- Headers: None required.
- Validation: None (read-only, no auth).
- Success Response: Array of `{ code, name, priceCents, ltrDailyPriceCents, multipleSms, rentMinutes }` for active services only, sorted by name.
- HTTP Status (success): `200 OK`.
- Error Response: None expected under normal operation.
- HTTP Status (error): N/A.
- Business Rule: None.
- Database Interaction: Read `services`.
- Edge Cases: Zero active services configured — returns an empty array, not an error.

### 15.5 Admin Endpoints

All admin endpoints share: Authentication — session token required. Authorization — `role === admin` (RES-001); a non-admin session receives `403 Forbidden`, no session receives `401 Unauthorized`. Headers — Authorization header carrying the session token. These are not repeated per endpoint below.

**API-053**
- Method: `GET`
- Endpoint: `/admin/overview`
- Purpose: Live operational snapshot (REQ-050).
- Request Parameters: None. Request Body: None.
- Validation: None (read-only).
- Success Response: `{ totalUsers, activeRentals, todaysRevenueCents, primaryProvider: { name, liveBalanceCents, healthStatus } | null }`.
- HTTP Status (success): `200 OK`. Error Response: standard forbidden/unauthorized. HTTP Status (error): `403`/`401`.
- Business Rule: None.
- Database Interaction: Read `users`, `rentals`, `provider_accounts`.
- Edge Cases: No active provider configured — the provider portion reflects a "none configured" state rather than erroring the whole request.

**API-055**
- Method: `GET`
- Endpoint: `/admin/services`
- Purpose: List every service, active and inactive, with provider mappings (Section 18.3).
- Request Parameters: None. Request Body: None.
- Validation: None (read-only).
- Success Response: All services including provider mappings.
- HTTP Status (success): `200 OK`. Error Response: standard forbidden/unauthorized. HTTP Status (error): `403`/`401`.
- Business Rule: None.
- Database Interaction: Read `services`, `provider_service_map`.
- Edge Cases: None beyond standard auth failure.

**API-050**
- Method: `POST`
- Endpoint: `/admin/services`
- Purpose: Create a new service (REQ-041).
- Request Parameters: None.
- Request Body: `{ name, code, basePriceCents (int > 0), rentMinutes?, multipleSms?, providerServiceCode, providerCostCents (int > 0) }`.
- Validation: Service code must be unique; price and provider cost must be positive integers.
- Success Response: The created service.
- HTTP Status (success): `201 Created`.
- Error Response: Duplicate code; no active provider account.
- HTTP Status (error): `409 Conflict`; `404`.
- Business Rule: BR-051.
- Database Interaction: Insert into `services` and `provider_service_map`.
- Edge Cases: An admin intends to map to a specific non-default provider (BR-051 edge case).

**API-051**
- Method: `PATCH`
- Endpoint: `/admin/services/:id`
- Purpose: Update a service's price/active-status/multi-SMS flag (REQ-042).
- Request Parameters: `id` (path parameter, service id).
- Request Body: `{ basePriceCents?, isActive?, multipleSms? }` (all optional).
- Validation: Price, if supplied, must be a positive integer.
- Success Response: The updated service.
- HTTP Status (success): `200 OK`.
- Error Response: Service not found.
- HTTP Status (error): `404`.
- Business Rule: None.
- Database Interaction: Update `services`.
- Edge Cases: Deactivating a service with existing `WAITING` rentals — those rentals are unaffected (REQ-042 edge case).

**API-056**
- Method: `GET`
- Endpoint: `/admin/users`
- Purpose: List all users (REQ-051).
- Request Parameters: None. Request Body: None.
- Validation: None (read-only).
- Success Response: Up to 200 users (most recent signup first): `{ id, email, balanceCents, rentalLimit, isBanned, createdAt }`.
- HTTP Status (success): `200 OK`. Error Response: standard forbidden/unauthorized. HTTP Status (error): `403`/`401`.
- Business Rule: None.
- Database Interaction: Read `users`.
- Edge Cases: More than 200 users exist — only the most recent 200 shown (C-09).

**API-052**
- Method: `PATCH`
- Endpoint: `/admin/users/:id`
- Purpose: Adjust a user's balance/ban/rental limit (REQ-052).
- Request Parameters: `id` (path parameter, user id).
- Request Body: `{ balanceAdjustmentCents? (signed int), isBanned?, rentalLimit? }`.
- Validation: Signed integer for the balance delta; non-negative integer for the rental limit.
- Success Response: The updated user.
- HTTP Status (success): `200 OK`.
- Error Response: User not found.
- HTTP Status (error): `404`.
- Business Rule: BR-050.
- Database Interaction: Update `users`; insert into `admin_audit_log`, and into `transactions` if a balance delta was included.
- Edge Cases: A balance-decreasing adjustment that would take the balance negative — not guarded at this layer (Section 43, Recommendation 1).

**API-057**
- Method: `GET`
- Endpoint: `/admin/providers`
- Purpose: List provider accounts, ordered by priority (REQ-053).
- Request Parameters: None. Request Body: None.
- Validation: None (read-only).
- Success Response: All provider accounts, ordered by priority.
- HTTP Status (success): `200 OK`. Error Response: standard forbidden/unauthorized. HTTP Status (error): `403`/`401`.
- Business Rule: None.
- Database Interaction: Read `provider_accounts`.
- Edge Cases: None beyond standard auth failure.

**API-058**
- Method: `PATCH`
- Endpoint: `/admin/providers/:id`
- Purpose: Toggle a provider account's active status (REQ-053).
- Request Parameters: `id` (path parameter, provider account id).
- Request Body: `{ isActive (required) }`.
- Validation: `isActive` must be boolean.
- Success Response: The updated provider account.
- HTTP Status (success): `200 OK`.
- Error Response: Standard forbidden/unauthorized, or not-found for an invalid id.
- HTTP Status (error): `403`/`401`/`404`.
- Business Rule: BR-030.
- Database Interaction: Update `provider_accounts`.
- Edge Cases: Deactivating the only active provider — no new rentals possible until a provider is reactivated (REQ-053 edge case).

**API-054**
- Method: `GET`
- Endpoint: `/admin/payments`
- Purpose: Cross-user transaction feed for reconciliation (REQ-054).
- Request Parameters: None. Request Body: None.
- Validation: None (read-only).
- Success Response: Up to 200 transactions (most recent first) across all users, including each user's email.
- HTTP Status (success): `200 OK`. Error Response: standard forbidden/unauthorized. HTTP Status (error): `403`/`401`.
- Business Rule: None.
- Database Interaction: Read `transactions`, joined with `users`.
- Edge Cases: Same 200-row cap as API-056 (C-09).

### 15.6 Legacy API (sms-activate-compatible)

**API-060**
- Method: `GET`
- Endpoint: `/stubs/handler_api.php`
- Purpose: sms-activate-compatible automation endpoint (REQ-060).
- Authentication: `api_key` query parameter (hashed lookup).
- Authorization: Resolves to the key's owning account; that account's own data only (RES-002, RES-006).
- Request Parameters: `api_key` (required), `action` (required), plus action-specific parameters (see table below).
- Request Body: None (all parameters via query string, per the legacy protocol's convention).
- Headers: None beyond standard request headers.
- Validation: Key must resolve, by hash, to an existing, unbanned user; action-specific parameters validated per action.
- Success Response: Plain-text body for every action except `getPrices`, which returns a JSON string under the same content-type header.
- HTTP Status (success): `200 OK` for every successfully-dispatched action — the outcome is encoded in the text body, not the HTTP status.
- Error Response: Missing/invalid `api_key` → `BAD_KEY`; banned user → `BANNED`.
- HTTP Status (error): `401` for both of the above; every other business-level error is still `200 OK` with an error string in the body (BR-070, BR-071).
- Business Rule: BR-070, BR-071; shares the same underlying rental/service logic as the session API (REQ-061).
- Database Interaction: Read `users`, `services`, `provider_service_map`; read/insert/update `rentals`, `sms_codes` (depending on action).
- Edge Cases: An unrecognized `action` value returns `BAD_ACTION` rather than an HTTP-level error.

| `action` | Extra parameters | Response format |
|---|---|---|
| `getBalance` | — | `ACCESS_BALANCE:{dollars}` |
| `getNumber` | `service` (required), `areas`, `carriers`, `max_price` (dollars) | `ACCESS_NUMBER:{rentalId}:{phoneNumber}` on success; else one of `MAX_PRICE_EXCEEDED`, `NO_BALANCE`, `TOO_MANY_ACTIVE_RENTALS`, `BAD_SERVICE`, `NO_NUMBERS` (BR-070) |
| `getStatus` | `id` (required) | `STATUS_OK:{code}` · `STATUS_WAIT_CODE` · `STATUS_CANCEL` (any non-received/waiting status) · `BAD_ID` |
| `setStatus` | `id` (required), `status` (`8`=cancel, `6`=finish) | `ACCESS_CANCEL` · `ACCESS_READY` (BR-071) · `ACCESS_ACTIVATION` · `BAD_STATUS` · `BAD_ID` |
| `getPrices` | — | JSON string: `{ [serviceCode]: "priceInDollars" }` |
| (unrecognized) | — | `BAD_ACTION` |

### 15.7 System Endpoint

**API-070**
- Method: `GET`
- Endpoint: `/health`
- Purpose: Liveness check (Section 34.3).
- Authentication: None.
- Authorization: None.
- Request Parameters: None.
- Request Body: None.
- Headers: None required.
- Validation: None.
- Success Response: `{ status: "ok", service: "backend", time }`.
- HTTP Status (success): `200 OK`.
- Error Response: None defined.
- HTTP Status (error): N/A.
- Business Rule: None.
- Database Interaction: None.
- Edge Cases: Does not verify database/queue/broker connectivity — a process that is up but has lost its database connection would still report `ok` (see C-18, Section 42).

### 15.8 Global API Behaviors

- **Pagination**: no endpoint implements pagination — list endpoints use a fixed limit (20/50/200 depending on endpoint) with no way to fetch beyond that window. `Clarification Required (C-09)`.
- **Filtering/Sorting**: no query-param-based filtering or sorting exists on any list endpoint; all sorting is fixed server-side.
- **Rate limiting**: global limit of 120 requests/minute/IP, applies to every endpoint including the legacy API. No per-endpoint override exists yet (Section 20).
- **CORS**: origin allowlist via configuration; production boot fails without it set (Section 20).

---

## 16. Authentication & Authorization

### 16.1 Registration

REQ-001. Password minimum 8 characters, no maximum length currently enforced (a noted gap, Section 20). Password is hashed with a dedicated password-hashing algorithm before storage; the plaintext password is never logged or persisted.

### 16.2 Login

REQ-002. On success, a session token is signed with payload `{ subject: userId, email, role }` and a 7-day expiry. Login rejects with an identical error message for "no such email" and "wrong password" to avoid leaking which emails are registered.

### 16.3 Session Storage & Transport

- The session token is delivered to the frontend as `accessToken` in the response body when calling the backend directly.
- The frontend's own login/signup Route Handlers wrap this: they call the backend, then set the token as an **httpOnly, `sameSite: lax`** cookie (7-day expiry, `secure` automatically true in production). Client-side JavaScript in the browser never has access to this cookie's value.
- The frontend's server-side code reads this cookie and forwards it as an authorization header when calling the backend on the user's behalf — the browser itself never calls the backend directly for authenticated requests.

### 16.4 Session Verification — Two Independent Checks

| Layer | Mechanism | Purpose |
|---|---|---|
| Frontend | Edge-runtime route-gating middleware verifies the token against the shared secret | UX only: redirect to login (or away from admin routes) before a protected page even renders. **Not a security boundary.** |
| Backend | A session-token guard, re-checked on every single protected request, independent of what the frontend did | **The actual security boundary** (NFR-003). |

Both layers must use the identical signing secret — a hard operational requirement (Section 31).

### 16.5 Password Reset / Email Verification

`TBD / Clarification Required (C-10)`: Neither flow is implemented in the backend. "Forgot password"/"reset password" pages exist only as unconnected frontend UI stubs. No backend logic exists for either. Confirm before public launch whether these are release-blocking.

### 16.6 Two-Factor Authentication

Not implemented. Not currently in scope (Section 2).

### 16.7 Refresh Token Model

There is no separate refresh-token entity or endpoint pattern. The refresh operation (API-004) requires a **still-valid** session token and re-issues a new one with a fresh 7-day expiry (a sliding-session pattern) — it is not a classic long-lived-refresh/short-lived-access-token pair. `Clarification Required (C-11)`: confirm whether a true refresh-token model is required, or the current sliding-session approach is approved.

### 16.8 Role-Based Access Control (RBAC)

- Role is not a stored column — it is computed at login/signup time from the admin-email configuration (BR-060). Promoting/demoting a user requires a configuration change plus that user's next login, not an instant effect; the token's role claim is a snapshot at issuance time, not retroactively affected by a later role change until refreshed or expired.
- A role guard reads route-level role metadata and compares it against the authenticated request's resolved role. A mismatch results in `403 Forbidden`.

### 16.9 API Key Authentication (Legacy API Only)

- Generated via API-005. Format: a fixed prefix plus 24 random bytes as hex.
- Only the one-way hash is stored, chosen deliberately over the slower password-hashing algorithm because API keys are high-entropy random tokens (not user-chosen low-entropy passwords), so a fast deterministic hash enabling exact-match lookup is appropriate (BR-062).
- The API-key guard reads the key from the query string, hashes it, looks up the matching user, rejects with `401 BAD_KEY` if none found or `401 BANNED` if the matched user is banned. On success, the full user record is attached to the request.
- **A session token can never authenticate a legacy-API call, and an API key can never authenticate a session-API call** — the two guards are never combined on the same route (RES-006).

### 16.10 Logout

The frontend's logout route clears the session cookie. There is **no backend session-invalidation** — the underlying token remains cryptographically valid until its natural 7-day expiry even after the cookie is cleared client-side (see C-07, Section 42, and Section 8.7's workflow).

### 16.11 Authorization Failure Responses (Summary)

| Scenario | HTTP Status | Body |
|---|---|---|
| No/invalid/expired session token on a session-guarded route | 401 | Standard unauthorized response |
| Valid session, wrong role, on an admin route | 403 | Standard forbidden response |
| Missing/invalid API key on the legacy route | 401 | `BAD_KEY` |
| Banned user, session-guarded route | n/a — banned users are rejected at login (BR-061), not per-request; an already-issued token for a since-banned user is **not** independently rejected on each request (C-04) |
| Banned user, legacy-API route | 401 | `BANNED` (this check *is* re-verified per request, unlike the session-token path) |

---

## 17. UI/UX Documentation

Every screen below documents, in order: Page Name, Purpose, User Role, Components, Fields, Buttons, Actions, Validation, Loading State, Empty State, Error State, Success State, Responsive Behavior. A field reads `N/A — static page` where the screen genuinely has no data-dependent behavior at that field (e.g. a legal text page has no loading state to speak of).

### 17.1 Public Screens (no authentication)

**Page: Landing (`/`)**
- Purpose: First-impression marketing entry point.
- User Role: GUEST.
- Components: Hero section, feature highlights, call-to-action buttons.
- Fields: None.
- Buttons: "Sign up," "Log in."
- Actions: Navigate to signup/login.
- Validation: N/A.
- Loading State: N/A — static page.
- Empty State: N/A — static page.
- Error State: N/A — static page.
- Success State: N/A — static page.
- Responsive Behavior: Mobile-first Tailwind breakpoints.

**Page: Features (`/features`)**
- Purpose: Feature marketing content.
- User Role: GUEST.
- Components: Static feature-description sections.
- Fields: None.
- Buttons: Navigation links only.
- Actions: None beyond navigation.
- Validation: N/A.
- Loading State: N/A — static page.
- Empty State: N/A — static page.
- Error State: N/A — static page.
- Success State: N/A — static page.
- Responsive Behavior: Mobile-first.

**Page: Pricing (`/pricing`)**
- Purpose: Live service-price transparency (REQ-040).
- User Role: GUEST.
- Components: Live service-price table.
- Fields: None.
- Buttons: Navigation to signup.
- Actions: None beyond navigation.
- Validation: N/A.
- Loading State: Brief server-fetch of live prices; no client-visible spinner (server-rendered before the page is sent).
- Empty State: Zero active services renders an empty table, not an error.
- Error State: N/A — a fetch failure at render time is a page-level server error, not a distinct in-page error state.
- Success State: N/A — successful render is simply the populated table.
- Responsive Behavior: Table degrades to a stacked layout on narrow viewports.

**Page: FAQ / About / Contact / Terms / Privacy Policy**
- Purpose: Standard informational/legal content.
- User Role: GUEST.
- Components: Static content sections.
- Fields: Contact page may include a contact form. `Clarification Required`: no backend submission endpoint was found for a contact form; if present in the UI it is currently a stub with no connected send action.
- Buttons: Navigation links only (and a "Send" button on Contact, if the stub form is present).
- Actions: None beyond navigation.
- Validation: N/A (no working form to validate).
- Loading State: N/A — static page.
- Empty State: N/A — static page.
- Error State: N/A — static page.
- Success State: N/A — static page.
- Responsive Behavior: Mobile-first.

**Page: Login (`/login`)**
- Purpose: Existing-user authentication entry (REQ-002).
- User Role: GUEST.
- Components: Login form.
- Fields: Email (required, valid format), password (required).
- Buttons: "Log in."
- Actions: Submit credentials; navigate to signup or forgot-password.
- Validation: Both fields required client-side as a convenience; server-side validation is authoritative.
- Loading State: Submit button shows a busy state while the request is in flight.
- Empty State: N/A — a form has no "empty list" state.
- Error State: Inline message for invalid credentials or banned account (REQ-002, REQ-006).
- Success State: Redirect to `/dashboard`.
- Responsive Behavior: Mobile-first.

**Page: Signup (`/signup`)**
- Purpose: New-account creation (REQ-001).
- User Role: GUEST.
- Components: Signup form.
- Fields: Email (required, valid format), password (required, min 8 chars), referral code (optional).
- Buttons: "Create account."
- Actions: Submit new-account details; navigate to login.
- Validation: Per REQ-001 — email format, password minimum length.
- Loading State: Submit button shows a busy state while the request is in flight.
- Empty State: N/A.
- Error State: Duplicate-email conflict; field-specific validation failures.
- Success State: Immediate session established, redirect to `/dashboard`.
- Responsive Behavior: Mobile-first.

**Page: Forgot Password / Reset Password (`/forgot-password`, `/reset-password`)**
- Purpose: Intended password-recovery flow.
- User Role: GUEST.
- Components: A form is rendered.
- Fields: Email (forgot-password); new password (reset-password).
- Buttons: A submit button is rendered.
- Actions: **UI stub only** — the button has no connected backend flow (REQ-008, C-10). Submitting has no effect.
- Validation: N/A — not connected to any backend validation.
- Loading State: N/A — no request is actually sent.
- Empty State: N/A.
- Error State: N/A — no error can occur since no real request is made.
- Success State: N/A — no real completion occurs.
- Responsive Behavior: Mobile-first.

**Page: Legacy API Developer Docs (`/api`)**
- Purpose: Human-readable reference for the legacy, key-authenticated endpoint (Section 15.6) for developers integrating programmatically.
- User Role: GUEST (public documentation).
- Components: Static reference content describing actions/parameters/response formats.
- Fields: None.
- Buttons: None beyond page navigation.
- Actions: None.
- Validation: N/A.
- Loading State: N/A — static page.
- Empty State: N/A — static page.
- Error State: N/A — static page.
- Success State: N/A — static page.
- Responsive Behavior: Mobile-first.

**Page: Public Referral Landing (`/referral`)**
- Purpose: Intended public referral-program landing page.
- User Role: GUEST.
- Components: A heading and short explanatory text.
- Fields: None functional.
- Buttons: None functional.
- Actions: **Stub only** — Phase 2 (referral system not enforced, BR-080).
- Validation: N/A.
- Loading State: N/A — static stub.
- Empty State: N/A.
- Error State: N/A.
- Success State: N/A.
- Responsive Behavior: Mobile-first.

**Page: Public Status (`/status`)**
- Purpose: Intended public system-status page.
- User Role: GUEST.
- Components: A heading and short explanatory text.
- Fields: None.
- Buttons: None.
- Actions: **Stub only** — no real uptime/incident data source is wired.
- Validation: N/A.
- Loading State: N/A — static stub.
- Empty State: N/A.
- Error State: N/A.
- Success State: N/A.
- Responsive Behavior: Mobile-first.

### 17.2 Client Dashboard Screens (authenticated USER/ADMIN)

**Page: Dashboard (`/dashboard`)** — the core screen.
- Purpose: Rent a number, watch for the code.
- User Role: USER, ADMIN.
- Components: Rent-a-number form, live rental table, service selector.
- Fields: Service (select, required), area code (optional), carrier (optional), max price (optional).
- Buttons: "Rent number," per-row "Cancel."
- Actions: Submit a rental request; cancel a `WAITING` rental.
- Validation: Per REQ-010–REQ-015; server errors surfaced verbatim (e.g. `NOT_ENOUGH_BALANCE`).
- Loading State: Form submit shows a busy state; the rental table performs a background poll every ~3 seconds (no full-page loading state after first render).
- Empty State: "No active rentals" when the table is empty.
- Error State: Inline error per the specific rejection reason (Section 15.2 error list).
- Success State: A newly created rental appears in the table at `WAITING`, transitions live to `RECEIVED` with the code displayed, or to `EXPIRED`/`CANCELLED`.
- Responsive Behavior: Table degrades to a stacked/card layout on narrow viewports (mobile-first Tailwind).

**Page: Wallet (`/wallet`)**
- Purpose: Balance, deposit, transfer, transaction history.
- User Role: USER, ADMIN.
- Components: Balance display, deposit form, transfer form, transaction history list.
- Fields: Deposit amount (required, ≥ $1.00); transfer recipient email (required, valid), transfer amount (required, ≥ 1 cent).
- Buttons: "Deposit," "Transfer."
- Actions: Submit a deposit request; submit a transfer request.
- Validation: Per REQ-031, REQ-034–REQ-037.
- Loading State: Deposit-form submit shows a busy state while the gateway call is in flight.
- Empty State: "No transactions yet" when history is empty.
- Error State: `TRANSFERS_DISABLED`, `CANNOT_TRANSFER_TO_SELF`, `NOT_ENOUGH_BALANCE`, recipient-not-found — each surfaced distinctly.
- Success State: Deposit form shows the returned payment address/amount/currency; transfer form clears and balance/history refresh.
- Responsive Behavior: Mobile-first, forms stack vertically on narrow viewports.

**Page: History (`/history`)**
- Purpose: Extended rental history view beyond the dashboard's live table.
- User Role: USER.
- Components: Full rental list (REQ-016), same data source as the dashboard table.
- Fields: None (read-only).
- Buttons: None.
- Actions: None beyond viewing.
- Validation: N/A.
- Loading State: N/A — server-rendered initial fetch, no client spinner.
- Empty State: "No rentals yet."
- Error State: N/A — a fetch failure at render time is a page-level server error, not a distinct in-page error state.
- Success State: N/A — successful render is simply the populated list.
- Responsive Behavior: Table degrades to a stacked layout on narrow viewports.

**Page: Profile (`/profile`)**
- Purpose: Account details, API key management.
- User Role: USER, ADMIN.
- Components: Account-detail display, API-key regeneration control.
- Fields: None editable in the current implementation beyond triggering regeneration.
- Buttons: "Regenerate API key."
- Actions: Trigger key regeneration (REQ-005).
- Validation: N/A (no editable fields to validate).
- Loading State: Button shows a busy state while the regeneration request is in flight.
- Empty State: N/A.
- Error State: Standard unauthorized message if the session has expired mid-action.
- Success State: Newly generated key displayed prominently, with a clear one-time-only notice.
- Responsive Behavior: Mobile-first.

**Page: Referrals (`/referrals`)**
- Purpose: Intended referral-link and earnings display.
- User Role: USER.
- Components: A heading and short explanatory text.
- Fields: None functional.
- Buttons: None functional.
- Actions: **Stub only** — Phase 2 (BR-080).
- Validation: N/A.
- Loading State: N/A — static stub.
- Empty State: N/A.
- Error State: N/A.
- Success State: N/A.
- Responsive Behavior: Mobile-first.

### 17.3 Admin Dashboard Screens (authenticated ADMIN only)

See Section 18 for full functional detail; this section covers each screen's UI-level structure.

**Page: Admin Overview (`/admin`)**
- Purpose: Live operational snapshot (REQ-050).
- User Role: ADMIN.
- Components: Four stat tiles (total users, active rentals, today's revenue, primary provider health).
- Fields: None (read-only).
- Buttons: None.
- Actions: None beyond viewing.
- Validation: N/A.
- Loading State: N/A — server-rendered initial fetch.
- Empty State: An empty platform (zero users/rentals) still renders the tiles with zero values, not an error; no active provider configured renders an explicit "no active provider" tile state.
- Error State: Standard forbidden/unauthorized message if accessed without the admin role.
- Success State: N/A — successful render is simply the populated tiles.
- Responsive Behavior: Tiles stack vertically on narrow viewports.

**Page: Admin Users (`/admin/users`)**
- Purpose: User account management (REQ-051, REQ-052).
- User Role: ADMIN.
- Components: User table with inline balance-adjustment, ban-toggle, and rental-limit controls.
- Fields: Balance delta (signed integer), ban flag (boolean toggle), rental limit (integer).
- Buttons: Per-row "Save," "Ban"/"Unban."
- Actions: Adjust balance; toggle ban status; change rental limit.
- Validation: Per REQ-052 — signed integer for the delta, non-negative integer for the limit.
- Loading State: Per-row save button shows a busy state while the request is in flight.
- Empty State: "No users" (not realistically reachable once the admin's own account exists, but defined for completeness).
- Error State: User-not-found (if a row's underlying record was deleted between page load and save — not currently possible since no delete path exists, but defined for completeness); field validation failures.
- Success State: Row reflects the updated values immediately, and an audit-log entry is recorded server-side (REQ-055).
- Responsive Behavior: Table degrades to a stacked/card layout on narrow viewports.

**Page: Admin Services (`/admin/services`)**
- Purpose: Service catalog management (REQ-041, REQ-042).
- User Role: ADMIN.
- Components: Service table, create-service form.
- Fields: Name, code (unique), retail price, provider service code, provider cost, rent-window minutes (optional), multi-SMS flag (optional).
- Buttons: "Create service," per-row "Edit."
- Actions: Create a new service; edit an existing service's price/active-status/multi-SMS flag.
- Validation: Per REQ-041–REQ-042 — unique code, positive integer prices.
- Loading State: Form/row submit shows a busy state while the request is in flight.
- Empty State: "No services yet" if the catalog is empty.
- Error State: Duplicate-code conflict; no active provider configured.
- Success State: New/updated service appears immediately in the table.
- Responsive Behavior: Table degrades to a stacked/card layout on narrow viewports; the create form stacks vertically.

**Page: Admin Providers (`/admin/providers`)**
- Purpose: Provider account activation control (REQ-053).
- User Role: ADMIN.
- Components: Provider account table with an active-status toggle.
- Fields: None editable beyond the toggle itself.
- Buttons: Per-row activate/deactivate toggle.
- Actions: Toggle a provider account's active status.
- Validation: `isActive` must be boolean (implicit in a toggle control).
- Loading State: Toggle shows a busy state while the request is in flight.
- Empty State: "No provider accounts configured" if none exist.
- Error State: Standard forbidden/unauthorized message if the session has expired mid-action.
- Success State: Toggle reflects the new state immediately.
- Responsive Behavior: Table degrades to a stacked layout on narrow viewports.
- Note: No create/edit-credentials UI exists on this screen (see C-21, Section 42).

**Page: Admin Payments (`/admin/payments`)**
- Purpose: Financial visibility/reconciliation (REQ-054), not editing.
- User Role: ADMIN.
- Components: Read-only transaction table across all users, including owner email.
- Fields: None (read-only).
- Buttons: None.
- Actions: None beyond viewing.
- Validation: N/A.
- Loading State: N/A — server-rendered initial fetch.
- Empty State: "No transactions yet" if none exist.
- Error State: Standard forbidden/unauthorized message if accessed without the admin role.
- Success State: N/A — successful render is simply the populated table.
- Responsive Behavior: Table degrades to a stacked layout on narrow viewports.

**Page: Admin CMS (`/admin/cms`)**
- Purpose: Intended site-wide content/announcement management.
- User Role: ADMIN.
- Components: A heading and short explanatory text describing the MVP-lite scope (a single announcement-banner field, deferred to Phase 2).
- Fields: None functional.
- Buttons: None functional.
- Actions: **Stub only** — no backend content-management entity exists (Section 2.2).
- Validation: N/A.
- Loading State: N/A — static stub.
- Empty State: N/A.
- Error State: N/A.
- Success State: N/A.
- Responsive Behavior: Mobile-first.

**Page: Admin Fraud (`/admin/fraud`)**
- Purpose: Intended fraud/anomaly monitoring.
- User Role: ADMIN.
- Components: A heading and short explanatory text.
- Fields: None functional.
- Buttons: None functional.
- Actions: **Stub only** — no backend fraud/anomaly-detection logic exists.
- Validation: N/A.
- Loading State: N/A — static stub.
- Empty State: N/A.
- Error State: N/A.
- Success State: N/A.
- Responsive Behavior: Mobile-first.

**Page: Admin Referrals (`/admin/referrals`)**
- Purpose: Intended referral-program administration.
- User Role: ADMIN.
- Components: A heading and short explanatory text.
- Fields: None functional.
- Buttons: None functional.
- Actions: **Stub only** — Phase 2, referral system not enforced (BR-080).
- Validation: N/A.
- Loading State: N/A — static stub.
- Empty State: N/A.
- Error State: N/A.
- Success State: N/A.
- Responsive Behavior: Mobile-first.

**Page: Admin Settings (`/admin/settings`)**
- Purpose: Intended platform-settings management.
- User Role: ADMIN.
- Components: A heading and short explanatory text.
- Fields: None functional.
- Buttons: None functional.
- Actions: **Stub only** — no backend settings entity exists; current configuration is entirely environment-variable-driven (Section 31).
- Validation: N/A.
- Loading State: N/A — static stub.
- Empty State: N/A.
- Error State: N/A.
- Success State: N/A.
- Responsive Behavior: Mobile-first.

### 17.4 General UI Conventions Applying to Every Screen

- Dark theme, one visual language across all three audiences.
- No component library; Tailwind CSS utility classes throughout.
- Stub pages render an explicit heading + deferred-status message rather than a blank/broken page — a deliberate choice so the full planned navigation structure is visible without presenting unfinished functionality as working.
- No formal accessibility audit has been performed against any screen. `Clarification Required (C-20)`: confirm whether a specific accessibility conformance standard is a launch requirement.
- No formal design-file deliverable (e.g. a separate design-tool file) exists — the implemented UI is the design of record. `Clarification Required (C-19)`: confirm whether a formal design-file deliverable is additionally required.

---

## 18. Admin Dashboard

All routes in this section require both a valid session and the ADMIN role (Section 4, Section 16). Each page follows the same implementation pattern: server-side initial data fetch, then an interactive component owning that screen's forms/tables.

### 18.1 Overview Module (`/admin`)
- Data: total user count, active rental count, today's revenue, primary provider balance/health (API-053).
- Purpose: single-glance operational snapshot, the first screen an admin sees.

### 18.2 User Management Module (`/admin/users`)
- Data: up to 200 users, most recent signup first (API-056).
- Actions: balance adjustment (signed cents delta), ban/unban toggle, rental-limit change (API-052, BR-050).
- Every action writes an audit-log row — enforced server-side, not bypassable from this UI.
- Search/filter/pagination: **not implemented** — the 200-row cap is a hard window with no way to page further (C-09).

### 18.3 Service Catalog Management Module (`/admin/services`)
- Data: all services, active and inactive, with provider mappings (API-055).
- Actions: create a new service (API-050, auto-maps to the active provider per BR-051), edit price/active-status/multi-SMS flag (API-051).
- Business rule surfaced: creating a service requires an active provider account to exist first — the create form will fail with a specific error otherwise.

### 18.4 Provider Account Management Module (`/admin/providers`)
- Data: all provider accounts, ordered by priority (API-057).
- Actions: toggle active status (API-058). **This toggle does not currently change which provider fulfills new rentals** — that is decided solely by the `PROVIDER_MODE` environment variable at process boot (BR-030 edge case, C-29); the toggle is a record-keeping/display flag in the current implementation, not a live operational switch.
- No UI exists to create a new provider account or edit its credentials/priority — those fields are currently a direct-database operation. `Clarification Required (C-21)`.

### 18.5 Transaction Ledger Module (`/admin/payments`)
- Data: up to 200 cross-user transactions, most recent first, including owner email (API-054).
- Read-only — no admin action originates from this screen (the ledger is append-only by design, BR-040).

### 18.6 Deferred / Stub Admin Modules
- **Content Management** (`/admin/cms`): MVP-lite scope note defers the full content editor to Phase 2; current scope is a single announcement-banner field.
- **Fraud Monitoring** (`/admin/fraud`): no backend fraud/anomaly-detection logic exists.
- **Referral Administration** (`/admin/referrals`): Phase 2, referral system not enforced (BR-080).
- **Platform Settings** (`/admin/settings`): no backend settings entity exists; current configuration is entirely environment-variable-driven (Section 31).

### 18.7 Roles Permitted
Only ADMIN. There is no Super Admin or Staff/support tier (C-05, C-06) — every admin has identical, full access to every module in this section; there is no per-admin permission scoping.

### 18.8 Reporting
No dedicated reporting module exists beyond the live Overview stats and the read-only Payments feed, both on-demand — no scheduled or exportable report generation exists (C-08).

---

## 19. Client/User Dashboard

All routes require an authenticated session (USER or ADMIN — an admin can use the client dashboard exactly as a regular user, in addition to the admin modules of Section 18).

### 19.1 Rent-a-Number Module (`/dashboard`) — Core Module

- Rent form: submits to API-010 with the service code and optional filters/max-price. Every documented error code (Section 15.2) is expected to surface distinctly, not as a generic failure.
- Live rental table: lists the user's rentals (API-011, up to 50, most recent first). The client polls this endpoint every ~3 seconds to reflect status transitions without manual refresh, matching the backend's own polling cadence.
- Cancel action: available per-row while a rental is `WAITING` (API-012, BR-012).
- Service list: sourced from the public services endpoint (API-030, active services only).

### 19.2 Wallet Module (`/wallet`)

- Balance + history: API-023.
- Deposit: API-020 (minimum 100 cents); the crypto payment address/amount/currency returned is displayed for the user to send funds to externally. The balance itself is credited asynchronously once the gateway's webhook fires (API-021, BR-041) — the UI only initiates the request, it never credits balance itself.
- Transfer: API-022. Expected error surfaces: `TRANSFERS_DISABLED` (BR-043 — an admin can disable a specific user's ability to send transfers), `CANNOT_TRANSFER_TO_SELF`, `NOT_ENOUGH_BALANCE`, recipient-not-found.

### 19.3 History Module (`/history`)

Extended view beyond the dashboard's live table — same underlying data source (API-011), presented for reviewing past rentals rather than only currently-active ones.

### 19.4 Account/Profile Module (`/profile`)

- Displays account info from API-003.
- API key regeneration: calls API-005 — the raw key is shown exactly once at this moment; the UI is the only place a user can ever retrieve their key in plaintext, since only its hash persists afterward.

### 19.5 Referral Module (`/referrals`)

Not implemented — stub only. Referral fields exist in the data model and are populated at signup, but no earnings-accrual or payout logic runs against them yet (Section 2.2, BR-080).

### 19.6 Roles Permitted

USER and ADMIN — an admin is never restricted from the client dashboard; the two role tiers are additive, not mutually exclusive route sets.

### 19.7 Real-Time Behavior Summary

No push mechanism exists anywhere in the client dashboard — every "live" behavior (rental status, balance updates) is achieved by client-side polling on a fixed interval, matching the backend's own polling design rather than the backend pushing state changes to connected clients (`Recommendation`, Section 43).

---

## 20. Security Documentation

Status legend: **Implemented** · **Partial** · **Not Implemented (action required)**.

### 20.1 Input Validation — Implemented
Every session-API endpoint runs through a global, strict validation pipe — unknown fields are rejected (`400`), not silently dropped or coerced. Every request-body shape declares explicit validation constraints (Section 21).

### 20.2 Authentication Security — Partial
- Implemented: dedicated password hashing (not a fast general-purpose hash), httpOnly/`sameSite: lax` session cookie, independent dual verification (frontend UX layer + backend enforcement layer — Section 16.4).
- Not implemented: email verification on signup, 2FA, maximum password length cap, dedicated brute-force throttling on login (it only benefits from the global 120 req/min/IP limit, which is too generous to meaningfully slow a targeted credential-stuffing attempt).

### 20.3 Authorization — Implemented (server-side, not just UI)
Role and API-key guards enforce every sensitive route server-side. The legacy API uses a completely separate guard mechanism — the two auth mechanisms are designed to never cross-authenticate (RES-006).

### 20.4 Password Security — Implemented (with one gap)
Dedicated password hashing, minimum 8 characters. **Gap**: no maximum length — an extremely long password could be used for a trivial hashing-cost denial-of-service. **Action Required**: add a max-length cap.

### 20.5 Rate Limiting & Abuse Prevention — Partial
- Implemented: a global rate limit (120 req/min/IP) on every route including the legacy API; a per-account concurrent-rental limit (default 20), enforced before any provider call.
- **Action Required**: dedicated, tighter rate limits on login, signup, and wallet transfer specifically — these are the highest-value targets for credential stuffing, spam-account creation, and balance-drain attempts.

### 20.6 CORS — Implemented
The allowlist is built from a configured, comma-separated origin list. In production, the application **refuses to boot** if this is unset, rather than silently falling back to a permissive default. Local development falls back to a fixed localhost origin when unset.

### 20.7 CSRF — Not Applicable / Not Implemented
The session cookie is `sameSite: lax`, which provides meaningful CSRF mitigation for the common case (cross-site form POSTs and cross-site script-initiated requests are blocked by the browser). No additional CSRF token mechanism is implemented. `Clarification Required (C-12)`: confirm whether `sameSite: lax` alone is an accepted mitigation for this application's risk profile, or whether an explicit CSRF token is required.

### 20.8 Secure HTTP Headers — Implemented
A standard security-headers middleware is applied globally — no custom overrides needed at current scale.

### 20.9 Injection Protection — Implemented (structural)
All database access goes through the ORM — no raw SQL string concatenation exists anywhere in the codebase, so classic SQL injection is structurally not possible in the current code. **Standing rule**: any future raw-query need must use parameterized placeholders, never string interpolation.

### 20.10 File Upload Security — Not Applicable
No file-upload feature exists (Section 25). When one is added, this section must be updated with allowed MIME types, max size, storage location/access-control, and public-serving rules.

### 20.11 Secret Management — Partial
- Implemented: environment file is excluded from version control; a placeholder-only example file ships instead; legacy API keys are hashed, never stored recoverable.
- **Action Required**: development-default secrets must never reach a production environment. Every secret (signing secret, database credentials, payment-gateway keys, provider API keys) must be replaced with real, rotated values sourced from a proper secret manager at deploy time.

### 20.12 Webhook Security — Implemented
The deposit webhook (API-021) verifies an HMAC signature over the **raw** request body — the exact bytes the gateway signed are what gets verified, not a re-serialized copy of the parsed JSON — before trusting any payload. An attacker cannot forge a "payment finished" callback without the shared secret.

### 20.13 API Abuse Prevention — Partial
Concurrency limit (BR-022) and global rate limiting cover the obvious cases. No anomaly/fraud detection exists.

### 20.14 Sensitive Data Protection — Implemented
API responses are hand-shaped, never a raw database row — password hashes and API-key hashes are never included in any response mapping, so they cannot be accidentally serialized out. One lower-severity item: a transaction's full metadata (which can include a counterparty's email on a transfer) is returned as-is on the wallet endpoint — acceptable since it is the requesting user's own data.

### 20.15 Access Control — Implemented
See Section 4 (roles/permissions) and Section 16 (auth enforcement) in full.

### 20.16 Audit Logging — Implemented
Every state-changing admin action writes an audit-log row recording the acting admin's identity, the action name, the target entity, and the change payload (BR-050, BR-051, REQ-055).

### 20.17 Consolidated Action List Before Production
1. Set a real production CORS origin (code-level fix already implemented).
2. Replace every development-default secret with real, rotated production values.
3. Add dedicated rate limits on login, signup, and transfer.
4. Decide on email verification requirement (Clarification).
5. Cap maximum password length.
6. Decide on CSRF token requirement, if any (Clarification).

---

## 21. Validation Rules

Consolidated validation rules for every significant form field, API parameter, and database constraint — the authoritative source for any single field's rule is whichever `class-validator`-equivalent constraint the backend enforces; this table restates it for quick reference.

| Field | Required/Optional | Rule |
|---|---|---|
| `email` (signup/login/transfer recipient) | Required | Must be a syntactically valid email address |
| `password` (signup) | Required | Minimum 8 characters; no maximum currently enforced (Section 20.4 gap) |
| `referralCode` (signup) | Optional | If present and unmatched, silently ignored — no error |
| `serviceCode` (rental creation) | Required | Must resolve to an existing, active service |
| `areaCode`, `carrier` (rental creation) | Optional | Passed through to the provider, not independently validated by odoSMS |
| `maxPriceCents` (rental creation) | Optional | Must be a positive integer if supplied |
| `amountCents` (deposit) | Required | Integer, minimum 100 (i.e. $1.00) |
| `toEmail` (transfer) | Required | Valid email format; must resolve to an existing account not equal to the sender's own |
| `amountCents` (transfer) | Required | Integer, minimum 1 |
| `balanceAdjustmentCents` (admin user adjust) | Optional | Signed integer if supplied |
| `isBanned` (admin user adjust) | Optional | Boolean if supplied |
| `rentalLimit` (admin user adjust) | Optional | Non-negative integer if supplied |
| `code` (service create) | Required | Must be unique across all services |
| `basePriceCents` (service create/update) | Required on create, optional on update | Positive integer |
| `providerCostCents` (service create) | Required | Positive integer |
| `isActive` (provider toggle) | Required | Boolean |
| `api_key` (legacy API) | Required | Must resolve, by hash, to an existing, unbanned user |
| Every session-API request body | — | Any field not explicitly declared on the endpoint's expected shape is rejected outright (`400`), not dropped |

**Database-level constraints** (Section 13): unique constraints on `users.email`, `users.apiKeyHash`, `users.referralCode`, `services.code`, `provider_accounts.providerName`, `pending_deposits.gatewayPaymentId`, `referrals.referredId`, `push_devices.deviceToken`; composite unique constraint on (`serviceId`, `providerAccountId`) in `provider_service_map`.

**Dependency validation**: creating a service (REQ-041) depends on an active provider account already existing — this is a cross-entity dependency check, not a single-field rule.

---

## 22. Error Handling

### 22.1 Session API Error Handling
No custom global exception filter is currently registered. Error handling relies on the framework's built-in exception system:
- Services throw typed HTTP-error objects directly with a message string (e.g. a bad-request error carrying `NOT_ENOUGH_BALANCE`).
- The framework converts these into a standard JSON error shape: `{ statusCode, message, error }`.
- The global validation pipe throws its own bad-request error automatically when a request body fails its declared constraints — this is the source of most `400` responses and is not hand-written per endpoint.
- An uncaught, non-HTTP error (a genuine bug) falls through to the framework's default handler, returning a generic `500 Internal Server Error` and logging the stack trace to console output (Section 34) — no custom `500` message is ever surfaced to the client, avoiding accidental leakage of internal detail.

Every specific error code referenced throughout this document (`NOT_ENOUGH_BALANCE`, `MAX_PRICE_EXCEEDED`, `TOO_MANY_ACTIVE_RENTALS`, `TRANSFERS_DISABLED`, `CANNOT_TRANSFER_TO_SELF`, `ACCESS_READY`, etc.) is the literal message string thrown at the point of failure — see Section 15 for the full per-endpoint error list and Section 7 for the business rule each one enforces.

| Error type | Cause | HTTP Status | User Message | Developer Log | Recovery Behavior |
|---|---|---|---|---|---|
| Validation failure | Request body fails declared field constraints | 400 | Field-specific validation message | Not separately logged | Client corrects input and resubmits |
| Business-rule rejection (e.g. `NOT_ENOUGH_BALANCE`) | A named business condition fails | 400 | The specific error code/message | Not separately logged (a documented gap, see below) | Client sees the reason and can act (e.g. deposit more funds) |
| Not found | Entity doesn't exist or isn't owned by the caller | 404 | Generic not-found message | Not separately logged | Client corrects the reference or gives up |
| Unauthorized | Missing/invalid/expired session or API key | 401 | Standard unauthorized message | Not separately logged | Client re-authenticates |
| Forbidden | Valid auth, wrong role | 403 | Standard forbidden message | Not separately logged | N/A — client lacks permission |
| Conflict | Duplicate unique field (e.g. service code, email) | 409 | Conflict message | Not separately logged | Client changes the conflicting value |
| Unhandled exception | Genuine bug | 500 | Generic server-error message, no internal detail | Stack trace logged to console | Requires a code fix; not user-recoverable |

### 22.2 Legacy API Error Handling
The legacy API does **not** use HTTP status codes for business errors the way the session API does — it always returns `200 OK` with a plain-text body encoding the outcome, per the third-party protocol it mimics (BR-070, BR-071). The two genuine HTTP-level failures on this surface are authentication-related: `401 BAD_KEY` and `401 BANNED` — these alone use a real non-200 status, since they represent the request never reaching the action dispatcher at all.

### 22.3 Frontend Error Handling
- The frontend's same-origin Route Handler layer forwards the backend's response status and body largely as-is back to the browser fetch call that triggered them.
- Interactive components handling form submission read the response body's message and render it inline near the relevant field or as a page-level alert — there is no single shared error-display component audited as consistent across every screen; each interactive component handles its own error display.
- A network-level failure (backend unreachable) is handled by each component's own local error-catch around its data call — there is no global error boundary standardizing this across the app. `Clarification Required (C-22)`: confirm whether a shared error-display convention is required.

### 22.4 Webhook Error Handling
The deposit webhook returns `401 Unauthorized` for an invalid/missing signature and otherwise always returns success even for a payload that is a no-op (unknown payment id, already-finished, non-finished status) — deliberate, so the gateway is not told to retry-forever over a payload the backend has already correctly decided requires no action (BR-041).

### 22.5 Error Logging vs. Error Response (Distinction)
An error returned to a client is not automatically written to the operational log — only a specific subset of service methods (provider/queue/event failures, Section 34) log anything explicitly. A business-rule rejection like `NOT_ENOUGH_BALANCE` is not itself logged anywhere; it is only visible in the HTTP response at the moment it happens. `Recommendation` (Section 43): add a global exception filter once request-level logging exists, so every non-2xx response is captured in one place.

---

## 23. Notification System

### 23.1 Notification Channels — Current State

| Channel | Status | Detail |
|---|---|---|
| In-app / dashboard | Implemented | Rental status, wallet balance, and transaction changes are visible via the client polling the relevant endpoint — there is no separate "notifications" feed; the data itself is the notification. |
| Push notifications | **Not functional** | Device-token registration exists and a consumer service listens for the "code received" event, but no actual push-provider integration is wired — the consumer currently logs the event, it does not send a device push. |
| Email notifications | Not implemented | No transactional email is sent for any event (signup confirmation, deposit received, code received, low balance, etc.). |
| Webhook notifications (to end users) | Table exists, unused | A per-user webhook-URL entity allows one `url` per user in principle, but nothing in the current codebase ever calls it. |

### 23.2 Event Source
The one real-time event that exists end-to-end is "code received," published to the internal event bus whenever the polling job detects a new code for a `WAITING` rental (Section 9.5). This is the sole domain event in the system today — no other lifecycle event (deposit confirmed, rental expired, admin adjustment) is published as a discrete event; those are only reflected as direct database state changes.

### 23.3 Trigger / Recipient / Message / Status / Retry / Failure Handling

| Aspect | Current behavior |
|---|---|
| Trigger | Rental polling job detects a code for a `WAITING` rental |
| Recipient | The rental's owning user (identified via the rental record) |
| Notification type | Push (intended); not yet sent |
| Message | Not yet defined — no push payload/template exists |
| Status tracking | None — no delivery-status field exists for this event |
| Retry | RabbitMQ's standard at-least-once delivery applies to the event itself, not to any downstream send (since none exists yet) |
| Failure handling | Not defined — no send exists yet to fail |

### 23.4 Delivery Guarantees
Event delivery for "code received" is at-least-once (standard queue behavior), with no deduplication key implemented on the consumer side. Since the consumer currently only logs the event and does not yet act irreversibly on it, duplicate delivery has no observable side effect today. **This must be revisited once a real push send is implemented**, to avoid double-notifying a user for the same code.

### 23.5 Clarification Required (C-17)
No approved specification exists for: which events should trigger a notification (code received? deposit confirmed? low balance? admin ban?); which channels are required for launch (push only, or also email); whether notification preferences are user-configurable. Until defined, the notification system remains at "event bus exists, no actual delivery."

---

## 24. Third-Party Integration

### 24.1 Integration Inventory

| Integration | Purpose | Direction | Status |
|---|---|---|---|
| Wholesale SMS Provider (primary, SMS-Man) | Primary SMS number provider | odoSMS → provider (outbound calls) | Implemented |
| Mock Provider | Local development/testing provider, no real network calls | Internal | Implemented |
| Tell A Bot | Secondary US-numbers SMS provider | odoSMS → provider (outbound calls, polling) | **Adapter implemented** (Section 24.6) — not yet activated in any environment: no live account credentials configured, and no service-code mappings seeded (C-30) |
| Crypto Payment Gateway | Wallet deposits | Bidirectional (odoSMS → gateway to create a payment; gateway → odoSMS webhook to confirm it) | Implemented |
| Additional wholesale providers (5sim, GrizzlySMS, etc.) | Identified during prior provider research | — | **Not yet implemented** — no adapter exists; referenced only in earlier planning discussions |

### 24.2 Provider Abstraction Layer

All SMS providers implement a common adapter interface — a method to acquire a number, a method to check status, a method to cancel, a method to check the account's live balance. Two further, optional, per-adapter fields exist to accommodate providers whose operational characteristics differ from the default: a minimum poll interval (`pollIntervalMs`) and a provider-reported rental expiry (`RentedNumber.expiresInSeconds`) — see Section 24.6 for why Tell A Bot's adapter uses both.

A router component holds a fixed reference to exactly one concrete adapter, selected once at process boot from the `PROVIDER_MODE` environment variable (BR-030) — **not** from the database's `ProviderAccount.isActive`/`priority` fields, despite those fields existing and being exposed in the admin panel (see BR-030's edge case and C-29). The rest of the application never talks to a concrete provider integration directly, only through the `ProviderAdapter` interface — this means adding a new provider is additive (a new adapter implementing the same interface, registered as a new `PROVIDER_MODE` option) and requires no change to rental-creation business logic. It does, currently, require a code change and a redeploy to switch providers (since selection is env-var-and-boot-time, not live/database-driven) — this is a direct consequence of the BR-030 discrepancy above, not a separate design choice.

### 24.3 Primary Provider Integration Detail

- Authentication: an API token, sent as a query parameter per the provider's own REST convention.
- Number acquisition, status polling, and cancellation each map to the provider's own corresponding endpoints.
- Failure handling: a non-success or provider-level error response is translated into the same adapter promise-rejection contract the router expects — provider-specific error shapes are not leaked to calling code.
- `Clarification Required (C-15)`: no retry/backoff policy is currently defined for transient provider failures (e.g. a momentary server error) — a failed provider call today surfaces as a rental-creation failure to the end user with no automatic retry.

### 24.4 Payment Gateway Integration Detail

- Outbound: the wallet service calls the gateway's invoice-creation API when a user requests a deposit, passing the amount and a callback URL.
- Inbound: the gateway calls back to the deposit webhook when a payment's status changes — this is the **only** inbound third-party integration in the system.
- Security: HMAC signature verification over the raw request body (Section 20.12) — this is the sole trust boundary protecting real balance credits from being forged by an arbitrary call to the webhook URL.
- Idempotency: an already-finished pending deposit short-circuits the handler — repeated webhook deliveries do not double-credit (BR-041).
- `Clarification Required (C-16)`: no dead-letter or manual-reconciliation process is defined for a webhook that never arrives despite the user's payment having actually completed on the payment network.

### 24.5 Provider Account Configuration

Provider account **rows** (`ProviderAccount`, DB-003) are created via a seed script or a direct database operation only — there is no admin-panel UI to create one (C-21). The admin panel's provider screen (Section 18.4) can only list existing rows and toggle their `isActive` flag, which — per BR-030's discrepancy note and C-29 — does not currently change which adapter actually serves rentals. Which adapter is live is instead a deploy-time decision (`PROVIDER_MODE`, Section 31), corrected here from an earlier, inaccurate version of this section that described it as database-driven.

### 24.6 Tell A Bot Integration Detail (Secondary Provider)

Tell A Bot (`tellabot.com`) is a US-phone-number OTP-receiving service with a documented developer API, added as a second concrete `ProviderAdapter` implementation alongside SMS-Man. This section records the integration exactly as reviewed against Tell A Bot's own published API reference.

**Authentication**: two query parameters on every request — `user` (account username/email) and `api_key` (generated on the provider's own account/profile page).

**Endpoint mapping** (all against a single base URL, `cmd` parameter selects the action):

| `ProviderAdapter` method | Tell A Bot `cmd` | Notes |
|---|---|---|
| `getNumber` | `request` | Maps `providerServiceCode` → `service`, `areaCode` → `areacode`. Tell A Bot has no direct equivalent of `carrier` — that parameter is not sent for this adapter (consistent with REQ-011's "passed through to the provider, not independently validated" wording: an unsupported passthrough parameter is simply not forwarded, not an error). |
| `getStatus` | `request_status`, followed by `read_sms` only when status is `Completed` | Tell A Bot splits "did a code arrive" from "what is the code" into two separate calls — this adapter makes the second call internally only after confirming the first shows `Completed`, so the rest of the system still sees a single `getStatus` call returning both status and code together, per the existing `ProviderAdapter` contract. |
| `cancel` | `reject` | Direct 1:1 mapping — Tell A Bot's own restriction (only a `Reserved` MDN can be rejected) mirrors BR-012's own `WAITING`-only cancellation guard. |
| `getBalanceCents` | `balance` | Returns a plain decimal-dollar string inside the JSON envelope; converted to integer cents by this adapter, consistent with every other balance-reporting integration in the system (NFR-004). |
| `getServiceCatalog` (optional interface member — see §24.2) | `list_services` | Omits the `service` filter to list every service. Each entry's `otp_available` (short-term stock — Tell A Bot's own docs call this "approximate", not live-exact) and `ltr_available` (long-term stock) are surfaced as `ProviderCatalogEntry.shortTermAvailable`/`longTermAvailable`. Used only for real, optional stock display (ServicesService — no fabricated numbers when no catalog-capable provider is active); never for rental-creation logic. |

**Two deliberate adapter-level design decisions** (both scoped to this adapter only — no other adapter or shared business logic is affected):

1. **Polling interval override.** Tell A Bot's own documentation recommends waiting at least 15 seconds between `request_status` polls, against this system's global 3-second default (BR-013). The `ProviderAdapter` interface now exposes an optional `pollIntervalMs` field for exactly this case; `TellabotAdapter` sets it to 15000. `RentalsService` and `RentalPollingProcessor` both use `adapter.pollIntervalMs ?? 3000` when scheduling a poll, so every other adapter's behavior is completely unchanged.
2. **Provider-reported expiry.** Tell A Bot returns its own per-request expiry countdown (`till_expiration`, in seconds) on `request`, which can differ from this system's fixed, per-service `rentMinutes` configuration. The `ProviderAdapter` interface now exposes an optional `expiresInSeconds` field on `RentedNumber` for this; when an adapter supplies it, `RentalsService.create` uses it to compute the rental's `expiresAt` instead of `Service.rentMinutes` — avoiding the correctness risk of marking a rental `EXPIRED` locally while the provider's own number is still live (or the reverse: continuing to poll past the provider's own expiry).

**Deliberately not implemented in this integration** (documented, not silently dropped):

- **Webhook-based delivery.** Tell A Bot's own documentation recommends its webhook over polling `read_sms` directly, and the webhook payload conveniently includes the parsed code (`pin`) in one push. This integration uses **polling only**, not the webhook, because Tell A Bot's webhook has **no signature or shared-secret verification mechanism documented anywhere** in its API reference — unlike the payment gateway's webhook (Section 20.12, HMAC-verified), a Tell A Bot webhook call cannot be cryptographically distinguished from a forged one. Building trust in an unauthenticated webhook (e.g. by re-confirming via a `read_sms` call before ever crediting anything) is recorded as a Recommendation (Section 43), not built now.
- **Priority/`markup` bidding.** Tell A Bot supports an optional bidding mechanism (`markup` parameter, an `Awaiting MDN` → `Reserved` state) for numbers under contention. This adapter never sends `markup`; if a request would otherwise return `Awaiting MDN` (no immediate number), the adapter treats it as a hard failure rather than tracking a new, longer-lived pending state — this keeps rental creation's existing synchronous "you get a number or an error, immediately" contract (REQ-010) intact. Adopting priority bidding would be a new business decision, not an adapter-level detail.
- **Multi-service single-MDN requests.** Tell A Bot supports requesting one phone number usable across up to five services at once. This does not fit the current data model (one `Rental` row maps to exactly one service, DB-005) and is not used.
- ~~**Automatic service-code/pricing sync.** `list_services` is now called (see the endpoint mapping table above) for optional stock display, but only ever read — nothing writes `provider_service_map` rows from its response. Those rows linking odoSMS's own services to Tell A Bot's service codes must still be created manually once a real account exists (C-30); none are fabricated or auto-synced here.~~ — **superseded, see Update 2026-11-18 below.**

~~**Provider account status**: an inactive `tellabot` `ProviderAccount` row is seeded (Section 13, DB-003) so the row structurally exists, but it carries a placeholder credential and zero service mappings — activating it for real traffic requires: real `TELLABOT_USER`/`TELLABOT_API_KEY` values (Section 31), setting `PROVIDER_MODE=tellabot`, and populating real `provider_service_map` rows against actual Tell A Bot service codes.~~ — **outdated, see Update 2026-11-18 below.**

**Update 2026-11-18**: Tell A Bot is now a real, live-active second provider, not just an implemented-but-dormant adapter.

- **Real account, real catalog, 770 mapped services** (plus Durian's ~2850) — populated through the admin "Add Service" catalog picker (one at a time or scripted in bulk via the same `POST /admin/services` endpoint), not manually typed codes. One entry (`Unlimited`) is still unmapped: Tell A Bot reports a $0.00 short-term wholesale cost for it (its real offering looks to be long-term-only — `ltrWholesaleCostCents` is populated, `wholesaleCostCents` is 0), and `CreateServiceDto.providerCostCents` requires a positive value, so it's deliberately left out pending a human pricing decision rather than faked.
- **`list_services` now writes, not just reads.** `ProviderCostSyncService.tick()` (gated by `PROVIDER_COST_SYNC_ENABLED`, on by default in dev — see docker-compose.yml) polls every catalog-capable provider's `getServiceCatalog()` every 5 minutes, writes any changed `providerCostCents`/`stockCount` into the existing `provider_service_map` rows, and re-derives `Service.basePriceCents` (cheapest active provider's cost + the fixed margin) via `ServicePricingService.syncSellPrice()`. It still never *creates* a new mapping from catalog data — that's always an explicit admin action — only keeps existing ones current. The bullet directly above (manual-only, read-only) described the state before this existed.
- **One enforced data-model invariant going forward: one `Service` row maps to exactly one `ProviderAccount`.** Multiple providers selling the same real product (e.g. both Durian and Tell A Bot offering "Facebook") are represented as **separate** `Service` rows sharing one `Service.familyKey` (see that field's own Prisma schema comment), never as two `provider_service_map` rows on the same `Service`. This was *not* true everywhere until today: a pre-existing bulk import had left 328 real-world products (plus the one this was first noticed on, "Facebook") with both providers mapped onto a single row — each was migrated onto the one-row-per-provider shape (new sibling row + shared `familyKey`, same customer-facing prices, zero visible change) specifically because the area-code/State rent-flow picker's eligibility check assumed this invariant and silently broke for every service that violated it. Any future script or admin action that maps a service to a provider must preserve this invariant.
- **Bulk-sync notifications are batched.** The first real run of the tick above (against ~741 never-before-synced mappings) fanned out one `SERVICE_PRICE_CHANGED`/`SERVICE_STOCK_CHANGED` notification *per affected service* and flooded the admin notification list with over 80,000 rows in under two minutes. `syncSellPrice()`/`applyStockRule()` now take a `silent` option; every caller that loops over many services (this tick, the Durian stock-sync tick, and a provider's Active-toggle re-check) passes it and sends exactly one summary notification per run instead.
- **Admin Services page has a Provider filter.** Finding "every service Tell A Bot carries" by text search doesn't work (a service's name/code rarely contains the word "tellabot") — the Services page now has a provider dropdown (`GET /admin/services?providerAccountId=...`) for this specifically.

---

## 25. File & Storage Management

**No file, image, or document upload feature exists anywhere in the current system.** No endpoint accepts a multipart upload, no storage bucket/service is integrated, and no schema field represents a stored file's path, size, or MIME type.

Because this feature does not exist, the file type, size, validation, storage, naming, access-control, download, delete, and security items normally required by this section are all `N/A` for the current scope (Section 2.2). If a file-upload feature is approved in the future (e.g. a profile picture, a support-ticket attachment, an admin-uploaded content asset), this section must be updated at that time with: allowed MIME types, maximum size, storage location and access-control model, naming convention, and a defined deletion/retention policy — none of that is invented here, since no such feature currently exists to define it for.

---

## 26. Testing Strategy

### 26.1 Current State (Honest Baseline)
Automated test coverage exists for two of the highest-business-risk modules (Wallet, Rentals) — 21 unit tests total, all passing. No other module has automated coverage yet. Earlier verification of the full signup → login → rent → poll → charge flow, the legacy API, and RBAC redirects was performed **manually** during development; that manual pass was valuable but is not repeatable or regression-proof, which is exactly what the 21 unit tests now begin to replace.

### 26.2 Test Types and Where They Apply

| Type | Status | Scope |
|---|---|---|
| Unit tests | **Implemented** (Wallet, Rentals) | Service-layer business logic in isolation, with database/provider/gateway dependencies mocked |
| Integration/API tests | Not implemented | Full HTTP request → module → (test) database round trip |
| Frontend component tests | Not implemented, not configured | Form validation, conditional rendering (e.g. role-aware navigation) |
| End-to-end tests | Not implemented, not configured | Full browser flows: signup → dashboard → rent → wallet |

At current scale, unit + integration tests on the backend are the priority — that is where the money logic lives. Frontend and end-to-end tests matter more once the UI stabilizes further past its current form.

### 26.3 Priority Order (Highest Business Risk First)

1. **Wallet logic** — balance arithmetic, transfer atomicity, deposit-webhook idempotency (a replayed callback must not double-credit a balance). **Done.**
2. **Rentals logic + the polling job** — the "no code, no charge" guarantee is the entire business model's trust mechanism; a bug here either loses revenue (charging nothing on a received code) or breaks the core promise (charging without delivery). **Rentals service logic done; the polling job itself is not yet directly tested.**
3. **Auth logic** — password hashing/verification, session-token issuance, the admin-email role-bootstrap logic, API-key hashing/lookup. **Not yet implemented.**
4. **Admin user/service adjustment logic** — balance adjustments and service pricing changes are admin-trusted but still need correctness tests (an off-by-one in a balance adjustment is still real money). **Not yet implemented.**
5. **Auth guards** (API-key guard, session guard, role guard) — bugs here mean either locked-out legitimate users or, worse, unauthorized access. **Not yet implemented.**

Everything else (services listing, provider health display, static pages) is lower risk and can have thinner coverage.

### 26.4 What "Good Coverage" Means Here — Beyond the Happy Path

For each module in Section 26.3, tests must cover: the success path; insufficient balance / unknown-inactive service / max-price-exceeded (each has a distinct error code); the concurrency limit; a banned user attempting login or a rental/wallet action; self-transfer and transfers-disabled; an invalid/expired session (must reject, not silently degrade); an invalid API key and a banned user via the legacy API; webhook replay and bad-signature rejection (a replayed valid webhook must not double-credit); a simulated provider failure (should surface as a clean rejection, not an unhandled exception).

### 26.5 Test Environment

Integration tests (once written) need a real, separate test database — not a mock — since ORM behavior (unique constraints, cascading relations, transaction semantics) is part of what is being verified. A disposable test database, reset between runs, never the development database.

### 26.6 CI Integration

Intended to run the test suite on every pull request, gating merge (Section 33). **Status: not yet wired into an actual CI pipeline** — the 21 tests currently only run when a developer invokes them manually.

### 26.7 Security, Performance, and User Acceptance Testing

| Type | Status |
|---|---|
| Security testing | No dedicated penetration test or automated security-scanning tool has been run; Section 20's action list is the current substitute for a formal security test pass. |
| Performance testing | No load/stress test has been performed; no formal performance SLO exists yet to test against (NFR-008, NFR-009). |
| Regression testing | The 21 existing unit tests are the current regression-prevention mechanism for Wallet/Rentals; nothing else is regression-covered yet. |
| User Acceptance Testing | Manual verification against the running application (Section 26.1) has served this role informally; no formal UAT sign-off process or checklist exists yet beyond Section 37's production-readiness checklist. |

### 26.8 Action Items Before Production

1. ~~Write unit tests for Wallet and Rentals~~ — **done.**
2. Write unit tests for Auth logic, admin adjustment logic, and the three guards (Section 26.3).
3. Stand up the CI test stage so this coverage doesn't silently regress (Section 33).
4. Add at least one end-to-end smoke test (signup → rent → wallet) before the first production release.

---

## 27. Test Cases

Every test case below is `Requirement ID`-traced. `TC-001` through `TC-021` are **implemented and passing** (verified via a direct test-runner invocation inside the backend's container: 2 test suites, 21 tests, all passed). Test cases beyond `TC-021` are defined as the required next coverage per Section 26.3 but are **not yet implemented** — marked accordingly.

### 27.1 Implemented Test Cases — Wallet Logic

| TC-ID | REQ-ID | Test Scenario | Precondition | Test Steps | Test Data | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|---|---|
| TC-001 | REQ-030 | Get wallet returns balance and recent transactions | Wallet service mocked with a known balance and transaction list | Call the get-wallet method | Mocked balance + 20 transactions | Returns the balance and the 20 most recent transactions | Matched expected | Pass |
| TC-002 | REQ-034 | Transfer blocked when transfers are disabled | Sender's `transfersEnabled = false` | Call transfer with a valid recipient/amount | Sender with `transfersEnabled: false` | Rejected with `TRANSFERS_DISABLED` | Matched expected | Pass |
| TC-003 | REQ-035 | Transfer blocked to self (case-insensitive) | Recipient email equals sender's own email in different case | Call transfer targeting the sender's own email in mixed case | `Sender@Example.com` transferring to `sender@example.com` | Rejected with `CANNOT_TRANSFER_TO_SELF` | Matched expected | Pass |
| TC-004 | REQ-036 | Transfer blocked on insufficient balance | Sender balance below transfer amount | Call transfer for more than the sender's balance | Sender balance 100, transfer amount 200 | Rejected with `NOT_ENOUGH_BALANCE` | Matched expected | Pass |
| TC-005 | REQ-037 | Transfer rejects unknown recipient | Recipient email matches no account | Call transfer to a nonexistent email | Unregistered email | Rejected, not-found error | Matched expected | Pass |
| TC-006 | REQ-034 | Transfer atomically debits sender and credits recipient | Valid transfer preconditions all satisfied | Call transfer with valid data | Sender balance 1000, transfer 300 | Sender debited 300, recipient credited 300, two ledger rows created | Matched expected | Pass |
| TC-007 | REQ-032 | Webhook rejects invalid signature before touching the database | A webhook call with a tampered/invalid signature | Call the webhook handler | Invalid signature header | Rejected `401`, no database read/write occurs | Matched expected | Pass |
| TC-008 | REQ-032 | Webhook silently ignores an unknown payment id | Valid signature, but no matching pending deposit exists | Call the webhook handler with an unknown payment id | Unknown `gatewayPaymentId` | No-op, no error surfaced | Matched expected | Pass |
| TC-009 | REQ-033 | Webhook does not re-credit an already-finished deposit | Matching pending deposit already `FINISHED` | Call the webhook handler again for the same payment | Deposit already `FINISHED` | No balance change, no duplicate ledger row | Matched expected | Pass |
| TC-010 | REQ-032 | Webhook updates only status for a non-finished gateway status | Valid signature, status is e.g. `confirming` | Call the webhook handler | Status = `confirming` | Only `PendingDeposit.status` updated, no balance change | Matched expected | Pass |
| TC-011 | REQ-032 | Webhook credits balance, ledgers a deposit, marks finished on success | Valid signature, status `finished`, matching pending deposit `WAITING` | Call the webhook handler | Status = `finished` | Balance credited, `DEPOSIT` transaction created, deposit marked `FINISHED` | Matched expected | Pass |

### 27.2 Implemented Test Cases — Rentals Logic

| TC-ID | REQ-ID | Test Scenario | Precondition | Test Steps | Test Data | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|---|---|
| TC-012 | REQ-013 | Rental rejects unknown service code | Service code does not exist | Call rental creation with an unknown code | Nonexistent `serviceCode` | Rejected, not-found error | Matched expected | Pass |
| TC-013 | REQ-013 | Rental rejects inactive service same as unknown | Service exists but `isActive = false` | Call rental creation for that service | Inactive service code | Rejected, identical not-found error to TC-012 | Matched expected | Pass |
| TC-014 | REQ-012 | Rental rejects when price exceeds supplied max price | Service price above the caller's `maxPriceCents` | Call rental creation with a low `maxPriceCents` | Service price 500, `maxPriceCents` 100 | Rejected with `MAX_PRICE_EXCEEDED` | Matched expected | Pass |
| TC-015 | REQ-014 | Rental rejects when user cannot afford the service | User balance below service price | Call rental creation | Balance 50, price 500 | Rejected with `NOT_ENOUGH_BALANCE` | Matched expected | Pass |
| TC-016 | REQ-015 | Rental rejects once user is at the concurrency limit | User already has `rentalLimit` active `WAITING` rentals | Call rental creation | `rentalLimit = 1`, 1 existing `WAITING` rental | Rejected with `TOO_MANY_ACTIVE_RENTALS` | Matched expected | Pass |
| TC-017 | REQ-010 | Rental rejects when active provider has no mapping for the service | No `ProviderServiceMap` row for this (service, active provider) pair | Call rental creation | Service with no mapping | Rejected, not-found error | Matched expected | Pass |
| TC-018 | REQ-010, REQ-019 | Rental created at service price, first poll scheduled, never charges up front | All preconditions satisfied | Call rental creation | Valid service, sufficient balance, under limit | Rental created `WAITING` at retail price, balance **not yet** decremented, first poll job scheduled | Matched expected | Pass |
| TC-019 | REQ-017 | Cancel rejects a rental not owned by the caller | Rental exists but belongs to a different user | Call cancel with a mismatched user | Rental owned by user B, cancel called as user A | Rejected, not-found error | Matched expected | Pass |
| TC-020 | REQ-017 | Cancel rejects an already-resolved rental | Rental status is `RECEIVED`/`EXPIRED`/etc., not `WAITING` | Call cancel | Rental status `RECEIVED` | Rejected with `ACCESS_READY` | Matched expected | Pass |
| TC-021 | REQ-017, REQ-020 | Cancel succeeds on a `WAITING` rental, no charge | Rental status `WAITING`, owned by caller | Call cancel | Valid `WAITING` rental | Provider told to release the number, rental marked `CANCELLED`, no charge | Matched expected | Pass |

### 27.3 Defined, Not Yet Implemented Test Cases

| TC-ID | REQ-ID | Test Scenario | Status |
|---|---|---|---|
| TC-022 | REQ-001 | Signup rejects a duplicate email | Not implemented |
| TC-023 | REQ-002 | Login rejects unknown email and wrong password with an identical message | Not implemented |
| TC-024 | REQ-006 | Login rejects a banned account | Not implemented |
| TC-025 | REQ-005 | API key regeneration invalidates the previous key immediately | Not implemented |
| TC-026 | REQ-052 | Admin balance adjustment writes both an audit-log row and a ledger transaction | Not implemented |
| TC-027 | REQ-041 | Service creation fails with no active provider account | Not implemented |
| TC-028 | RES-006 | An API key cannot authenticate a session-guarded route, and vice versa | Not implemented |
| TC-029 | REQ-006 / C-04 | An already-issued session for a since-banned user remains valid until natural expiry (documents the known gap, does not "fix" it) | Not implemented |
| TC-030 | REQ-060 | Legacy API `getNumber` maps each internal rental-creation error to its correct legacy string code (BR-070) | Not implemented |

---

## 28. QA & Bug Management

### 28.1 QA Approach Used to Date
No formal bug-tracking tool has been set up for this project yet — all QA to date has been conducted as live verification against a running instance of the application during development, with fixes made directly rather than logged and triaged separately in a dedicated tool. `Clarification Required (C-24)`: confirm which bug-tracking tool (if any) should be adopted before a wider team or external testers are involved.

### 28.2 Bug Severity Classification

| Severity | Definition | Example in this project's context |
|---|---|---|
| Critical | Data loss, security bypass, or incorrect money movement | A transfer that double-credits, or a webhook forgeable without a valid signature |
| High | A core flow (signup, login, rent, deposit) fails entirely | Number acquisition throwing an unhandled server error |
| Medium | A non-core flow fails, or a core flow fails only on an edge case | Admin service-edit form rejecting a valid input |
| Low | Cosmetic, or a stub/deferred feature behaving as documented (not a real defect) | A stub page rendering its placeholder text |

### 28.3 Bug Priority
Priority (how soon it must be fixed) is tracked separately from severity (how bad it is) — a Critical-severity bug affecting an edge case few users hit may be lower priority than a Medium-severity bug affecting every single signup. `Recommendation`: adopt an explicit priority scale (e.g. P0–P3) alongside the severity table above once more than one person is triaging.

### 28.4 Bug Lifecycle

```
Reported → Triaged (severity + priority assigned) → Assigned →
In Progress → Fixed → Verified (by someone other than the fixer,
where feasible) → Closed
                │
                └─ Reopened (if verification fails) → back to In Progress
```

### 28.5 Reproduction Process
A bug report should include: the exact steps taken, the expected result, the actual result, the account/role involved, and — where applicable — the specific request/response or error message observed. This is not currently enforced by a tool/template; it is the working convention observed during this project's own QA process.

### 28.6 Regression
Any bug fix touching Wallet or Rentals logic should have a corresponding test case added or updated in Section 27, so the same defect cannot silently reappear. This is the current regression-prevention mechanism; it does not yet extend to modules without any test coverage (Section 26.3).

### 28.7 Release Approval Process
`Clarification Required (C-24, cont.)`: no formal release-approval gate (e.g. "QA sign-off required before merge to the production branch") has been adopted yet; Section 37's production readiness checklist is the closest existing equivalent.

### 28.8 Historical Bug Log (Found & Fixed During Initial Build)

These were found through real, running-application verification (not code review alone) while verifying the end-to-end signup → login → rent → poll → charge flow and the legacy API, then fixed immediately:

| # | Bug | Root Cause | Fix |
|---|---|---|---|
| 1 | Dependency-resolution errors on install | Several framework packages predated the core framework's newest major-version peer-dependency support | Bumped to compatible versions |
| 2 | Database schema validation failure | An invalid comment syntax was used before a model definition | Corrected to the valid doc-comment syntax |
| 3 | ~15 type-check errors | A stricter compiler mode requires type-only imports for types used only in decorated signatures | Converted affected imports across ~10 files |
| 4 | Database JSON-field type errors | A generic metadata parameter and a validated-input-object instance weren't directly assignable to the ORM's expected JSON input type | Cast/spread into a plain object before passing as metadata |
| 5 | Message-queue library type mismatch | The library's connect call resolves a different type than what was declared | Corrected the declared type |
| 6 | Runtime crash on the container's base image (missing TLS library) | The minimal Linux base image ships no TLS CLI tool by default, so the database client's engine-detection picked the wrong binary target | Installed the missing package in the container image before the client-generation step |
| 7 | Local port conflict on the cache service's default port | An unrelated project's cache service already held that host port | Remapped the host-side port only; internal container-to-container communication unaffected |
| 8 | A background consumer permanently failed to connect to the message broker | No retry existed on the very first connection attempt — only on a later disconnect — and the broker wasn't guaranteed ready first | Added retry-with-backoff on the initial connect; made the consumer's startup wait for the broker's health check |

All eight were structural/build/runtime issues, not business-logic defects — no incorrect balance calculation, no incorrect rental-state transition, and no security bypass was found among them.

---

## 29. Git & Development Workflow

### 29.1 Repository Shape
One monorepo, one single command to bring up the entire local stack. Database, message broker, cache, and every application component live in this one repository and start together.

```
odosms/
├── docker-compose.yml
├── .env.example
├── package.json          (workspaces root)
├── docs/
└── apps/
    ├── backend/    core API
    ├── frontend/   ONE app: public website + client dashboard + admin
    │               dashboard, separated by role-based route access, not
    │               by separate deployables (Section 9.4)
    ├── mobile-bff/ backend-for-frontend for the future mobile app
    └── mobile/     (Phase 2) native app — not yet started
```

### 29.2 Branch Structure

**Permanent branches**

| Branch | Purpose | Rule |
|---|---|---|
| `main` | Production | Only ever receives a merge from `dev`, only at an actual release. Never commit directly. |
| `dev` | Integration | Every feature branch merges here first. Never commit directly — always via a feature branch. |

**Feature branches — `<area>/<developer-name>`**

| Area of work | Branch prefix | Folder(s) touched |
|---|---|---|
| Backend (core API) | `backend/<name>` | `apps/backend` |
| Frontend — client dashboard | `client-dashboard/<name>` | `apps/frontend` client route group |
| Frontend — admin dashboard | `admin-dashboard/<name>` | `apps/frontend` admin route group |
| Frontend — public website | `website/<name>` | `apps/frontend` public route group |
| Mobile backend-for-frontend | `mobile-bff/<name>` | `apps/mobile-bff` |
| Mobile app (Phase 2) | `mobile/<name>` | `apps/mobile` |
| Infra / Docker / CI / docs | `infra/<name>` | root-level files, `docs/` |

Each frontend route group maps 1:1 onto a branch prefix, so parallel work across different areas of the single frontend app stays low-conflict even though every branch ultimately lands in the same `dev` branch.

**Naming collision rule**: once a person has two things in flight in the same area at once, switch to `<area>/<name>-<short-task>` going forward — existing branches are not renamed retroactively.

### 29.3 Flow

```
backend/<name>            ─┐
client-dashboard/<name>   ─┤   (all land in apps/frontend, different route groups)
admin-dashboard/<name>    ─┼──►  dev  (integration)  ──►  main  (production, release only)
website/<name>             ─┤
mobile-bff/<name>          ─┘

hotfix/<name>  (branched from main, merged back into BOTH main and dev)
```

### 29.4 Rules
1. Never commit directly to `main` or `dev`.
2. Branch off the latest `dev`.
3. Commit and push regularly to the feature branch.
4. Open a pull request targeting `dev`, not `main`.
5. Prefer squash-merge into `dev` so history stays one clean commit per feature.
6. `dev` is what staging deploys from once CI/CD is wired up (Section 33).
7. `main` only moves forward via a release pull request `dev → main`, tagged — the final step of a release.
8. Production hotfixes: branch off `main`, fix, merge back into **both** `main` and `dev` immediately so `dev` never drifts from a shipped fix.

### 29.5 Commit Message Convention
Conventional Commits: `type(scope): description` — e.g. `feat(admin-dashboard): add services CRUD table`, `fix(backend): correct balance rounding`, `chore(infra): add healthchecks`.

### 29.6 Pull Request / Code Review Process
Every feature branch's changes are intended to reach `dev` via a pull request, not a direct merge — the review step is expected to check: does the change match this document's Section 5/7 (requirement/business-logic fidelity), does it include a test where Section 26 calls for one, does it follow Section 30's coding standards. `Clarification Required`: no formal PR template or mandatory-reviewer-count rule currently exists as an enforced policy; this is the intended process, not yet codified as a blocking check.

### 29.7 Docker-First Local Development
- Bring up the entire stack from the repo root with a single command.
- Every application component has its own development container configuration mounting live source for hot reload — no local database/broker/cache/runtime install is required, only the container platform.
- Copy the example environment file to a real one before the first run; the stack runs on placeholder development values otherwise (Section 31).

---

## 30. Coding Standards

### 30.1 Language & Type Safety
TypeScript across all application components — no plain JavaScript source files. The backend's stricter compiler configuration has a concrete, non-optional consequence: any type used only as a type in a decorated method/parameter signature **must** be imported as a type-only import, not a plain value import — otherwise the build fails. This is a compiler requirement, not a style preference.

### 30.2 Linting & Formatting

| App | Linter | Formatter | Notable deviations from defaults |
|---|---|---|---|
| Backend | Framework-recommended type-checked linting rules | Single-quote strings, trailing commas | An "explicit any" rule is disabled; two safety-related rules are downgraded to warnings rather than errors — pragmatic choices for early-stage velocity, not an endorsement of loose typing |
| Frontend | The frontend framework's recommended linting configuration | — (relies on the linter's own default formatting expectations) | None beyond the framework's own defaults |

`Clarification Required (C-23)`: confirm whether the backend's relaxed rules should tighten to hard errors before a wider team works on the codebase.

### 30.3 Backend Architectural Conventions (Mandatory, Not Optional)
1. **Controller → Service → Database** layering (Section 12.3) — a controller must never talk to the database directly, and business logic must never live in a controller.
2. **Provider Abstraction Layer** — code must never import a concrete provider integration outside of the router component and the provider module's own registration (Section 24.2).
3. **Money is always integer cents** — never a float — in every layer (NFR-004).
4. **The ledger is append-only** — no code path may update or delete an existing ledger row (BR-040).
5. **Every accepted request body must declare its full validated shape** — the global strict validation pipe means an undeclared field is a hard rejection, not a silent pass-through.

### 30.4 Frontend Architectural Conventions
1. **One application, three route groups** — never create a second frontend application for a new audience; add a new route group instead (Section 9.4).
2. **Server-side fetch → client-side interactivity** is the standard shape for a new page (Section 11.5–11.6); deviate only with a specific reason.
3. **The session token never touches client-side JavaScript** — no code may read the session cookie from client-side code or store a token in browser storage (Section 16.3).

### 30.5 Naming Conventions

| Element | Convention |
|---|---|
| Files (backend) | kebab-case, suffixed by role (`*.controller.ts`, `*.service.ts`, `*.module.ts`) |
| Files (frontend) | Component files PascalCase; route files follow the framework's fixed file-name convention |
| Folders | kebab-case, grouped by feature module |
| Functions/variables | camelCase |
| Classes/Components | PascalCase |
| Constants (true constants) | UPPER_SNAKE_CASE |
| Database tables/columns | snake_case at the physical-table level (Section 13), camelCase at the application-model level |
| Environment variables | UPPER_SNAKE_CASE |

### 30.6 Comments & Documentation
Comments explain *why*, not *what* — a comment restating what the next line obviously does is avoided. A comment is warranted only for a non-obvious constraint, an intentional workaround, or a decision that would otherwise surprise a future reader.

### 30.7 Reusable Code / Code Quality
- No business rule is duplicated across the two API surfaces (Section 30.3 point 1, REQ-061) — this is treated as a hard rule, not a style preference.
- New service-layer logic touching money or the core rental flow should follow the existing pattern of direct, dependency-injected unit testing (Section 26) rather than bootstrapping a full framework test harness — keeps tests fast and focused on business-rule branches.

### 30.8 What Is Deliberately Not Standardized Yet
No enforced minimum test-coverage percentage in CI (Section 33); no shared frontend error-display component convention yet (C-22); no enforced code-review checklist beyond the process described in Section 29.6. These are flagged rather than silently assumed, per this document's own ground rule against inventing unstated standards.

---

## 31. Environment Configuration

No real password, API key, token, or secret is written anywhere in this document — only variable names and their purpose.

### 31.1 Full Environment Variable Inventory

| Variable | Consumed by | Purpose | Production requirement |
|---|---|---|---|
| Database connection string | Backend | Connects to PostgreSQL | Real credentials, network-restricted (Section 32) |
| Message broker connection string | Backend, mobile backend-for-frontend | Connects to RabbitMQ | Real credentials, not a default guest account |
| Cache/queue connection string | Backend | Connects to Redis | Real connection string |
| Session-signing secret | Backend, frontend | Signs/verifies session tokens | A real, random, rotated value — **must be byte-identical between backend and frontend** (Section 16.4). Never a development default. |
| Admin email list | Backend | Comma-separated list bootstrapping the admin role at login (BR-060) | Real admin emails |
| CORS allowed origins | Backend | Comma-separated allowlist of frontend origins | Real production frontend origin(s) — boot fails without this set in production (Section 20.6) |
| Backend port | Backend, mobile backend-for-frontend | Bind port | Typically unchanged unless the deploy target requires otherwise |
| Provider mode | Backend | Selects which concrete adapter the router holds for the process lifetime: `mock` (no real calls), `live` (SMS-Man), or `tellabot` (Tell A Bot) — read once at boot, not re-evaluated per request (BR-030) | `live` or `tellabot` in production, chosen deliberately, not both at once |
| Primary provider API key | Backend | Authenticates to the wholesale SMS provider | Real provider token |
| Primary provider country/region id | Backend | Configures which market's numbers to source | Confirm correct value for the target market |
| Tell A Bot username | Backend (`TellabotAdapter`) | Account username/email for Tell A Bot's `user` query parameter | Real Tell A Bot account username, only when `PROVIDER_MODE=tellabot` |
| Tell A Bot API key | Backend (`TellabotAdapter`) | Account API key for Tell A Bot's `api_key` query parameter | Real Tell A Bot API key, only when `PROVIDER_MODE=tellabot` |
| Other secondary provider API keys (reserved) | — | **No adapter implementation consumes these yet** (Section 24.1) | Setting them currently has no effect |
| Payment gateway API key | Backend | Authenticates outbound calls to the payment gateway | Real gateway API key |
| Payment gateway webhook secret | Backend | HMAC key verifying webhook authenticity (Section 20.12) | Real secret — a blank/weak value here is a critical production blocker |
| Payment gateway webhook callback URL | Backend (passed to the gateway when creating a payment) | Where the gateway calls back | Must be a real, internet-reachable HTTPS URL — a local-only address does not work even in development, since the gateway calls this from the public internet |
| Email-service API key (reserved) | — | **No email-sending code currently exists in the backend** (Section 16.5, C-10) | Setting this has no effect until email is implemented |
| Push-provider credentials (reserved, three values) | — | **The push consumer does not yet call a real push provider** (Section 23.1) | Setting these has no effect until push-send is implemented |
| Public backend URL (browser-facing) | Frontend (browser-side) | The address the end user's browser calls directly | Real public backend URL |
| Internal backend URL (server-facing) | Frontend (server-side), mobile backend-for-frontend | The address used for server-to-server calls | Real backend URL reachable from wherever the frontend/mobile-bff process runs |

### 31.2 Variables That Are Currently No-Ops (Explicit Callout)
Several reserved variables (secondary SMS providers, the email-service key, the three push-provider credential values) exist for forward-compatibility — the name is already reserved so a future implementation doesn't need a naming decision — but setting them today changes no behavior, since no consuming code path exists yet. This is stated explicitly to avoid a false assumption that configuring them enables a working feature.

### 31.3 Per-Environment Summary

| Environment | Config source | Status |
|---|---|---|
| Local development | Inline environment blocks in the local container-orchestration file | Working |
| Staging | Not yet provisioned | **Not provisioned** (Section 32) |
| Production | Not yet provisioned — a real secret manager is required, never the local development defaults | **Not provisioned** |

### 31.4 Secret-Handling Rule
No file in this repository ever contains a real secret — the real environment file is excluded from version control; the checked-in example file ships placeholders only. Before any production deploy, every development-default value must be replaced (Section 20.11, Section 37).

---

## 32. Deployment Documentation

### 32.1 Current State (Honest Baseline)
**Only local, containerized development exists.** No staging or production infrastructure has been provisioned. Every deploy so far has been a manual local container start.

### 32.2 Container Images
Every application component currently has only a **development-mode** container image — mounting live source for hot reload, including development dependencies. **No production-mode image exists yet for any component.** This is a concrete, named gap: a production deploy cannot simply reuse these images. Each needs a production variant — a multi-stage build producing a compiled, optimized artifact with no bind-mounted source and no development dependencies in the final image. **Action Required** before any real deploy (Section 37).

### 32.3 Infrastructure Dependencies
Every deployment target (staging or production) needs, at minimum: PostgreSQL, RabbitMQ, Redis, a public HTTPS endpoint for the backend (required for the payment-gateway webhook — a local-only address cannot receive that callback), and a public HTTPS endpoint for the frontend.

`Clarification Required (C-25)`: no hosting provider/platform has been chosen yet (managed container platform, virtual machine plus container orchestration, a managed Kubernetes service, etc.) — this section describes what any target must provide, not a specific provider's setup steps, since none has been decided.

### 32.4 Deployment Sequence: Development → Build → Test → Staging → UAT → Production

```
Development (local containers, live source, hot reload)
        │
        ▼
Build (compile production-mode images once Section 32.2's gap is closed,
        tagged with the release version)
        │
        ▼
Test (automated test suite runs — Section 26; must pass)
        │
        ▼
Staging (deploy the built images; run the database migration in its
        non-interactive, automation-safe mode; run a smoke test)
        │
        ▼
UAT (manual verification against staging by a human — no formal UAT
        sign-off process is currently codified beyond this step existing)
        │
        ▼
Production (take a pre-deploy database backup — Section 35 — non-
        negotiable before running migrations against real data; run
        the migration; deploy the new images; run the production
        smoke test — Section 37)
```

### 32.5 Zero-Downtime Considerations
Not yet designed or tested. `Clarification Required (C-26)`: confirm whether zero-downtime deploys are a launch requirement, or a brief deploy window is acceptable at current scale.

### 32.6 Domain & TLS
Not yet provisioned — no production domain or TLS certificate exists for either the backend or frontend as of this document. This blocks the payment-gateway webhook callback URL from being real (Section 32.3) and is a blocking item in Section 37.

### 32.7 Docker Configuration
The local development stack is fully containerized: one orchestration file bringing up the database, message broker, cache, and every application component together, each with its own hot-reload development container image (Section 29.7). No production container orchestration configuration exists yet — this is the same gap as Section 32.2, restated at the orchestration level.

### 32.8 Rollback Strategy
- **Application rollback**: redeploy the previous image tag — a single command once the deploy target is chosen, since images are tagged per release, not just a floating "latest" tag.
- **Migration rollback**: database migrations are forward-only by default. Before running a migration against production, review whether it's backward-compatible with the currently-deployed application version for the duration of the deploy. For a destructive migration (a column/table drop), deploy in two steps across two releases: (1) stop using the field in application code, (2) drop it in a later migration — never both in the same release.
- **Full incident rollback**: if a bad release corrupts data rather than just misbehaving, this becomes a Section 35 disaster-recovery event, not a simple redeploy.

### 32.9 Action Items Before Production
1. Build production-mode container images for every application component (Section 32.2).
2. Choose and provision a hosting target (Section 32.3, C-25).
3. Acquire a production domain and TLS certificate (Section 32.6).
4. Decide the zero-downtime requirement (Section 32.5, C-26).
5. Execute the deployment sequence (Section 32.4) for the first time against staging before attempting production.

---

## 33. CI/CD

### 33.1 Current State (Honest Baseline)
**No CI/CD pipeline exists yet.** Every build, test run, and deploy so far has been manual on a local machine.

### 33.2 Pipeline Stages (Target — Not Yet Built)

**On every pull request (into `dev` or `main`)**
1. Install dependencies for every workspace.
2. Lint (Section 30.2).
3. Type-check.
4. Run the automated test suite — currently 21 unit tests exist (Section 27); this stage should run and report the real count even while coverage is partial, rather than being silently skipped.
5. Build each container image, to catch build-breaking changes before merge — this is exactly the class of failure (dependency version mismatches, schema errors) recorded in Section 28.8.

**A pull request must not be mergeable into `dev` if any of the above fail.**

**On merge to `dev`**
- Repeat the build step, then deploy the built images to staging.
- Run the database migration in its non-interactive, production-safe mode against the staging database.
- Run a basic smoke test against staging (Section 37's list, pointed at staging).

**On merge to `main` (release)**
- Only via a deliberate `dev → main` release pull request, tagged — never a direct commit.
- Build production images, tagged with the release version.
- Take a pre-deploy database backup (Section 35) — non-negotiable before running migrations against production data.
- Run the migration against production.
- Deploy the new images.
- Run the production smoke test (Section 37).

### 33.3 Suggested Trigger / Build / Test / Validation / Deployment / Rollback Summary

| Stage | Trigger | Detail |
|---|---|---|
| Build | Pull request opened/updated; merge to `dev`; merge to `main` | Compile, type-check, produce container images |
| Test | Same triggers as Build | Run the automated test suite (Section 26–27); report result count even when partial |
| Validation | Same triggers as Build | Lint, type-check must pass before build/test are considered meaningful |
| Deployment | Merge to `dev` (→ staging); merge to `main` (→ production, via release PR only) | Run database migration in non-interactive mode, then deploy images |
| Rollback | A failed post-deploy smoke test, or a discovered production incident | Redeploy the previous tagged image (Section 32.8); a data-corrupting incident escalates to Section 35 |

### 33.4 Suggested Tooling
A standard, widely-supported CI/CD platform integrated with the code-hosting provider is the natural fit given the repository's existing branching model (Section 29) — no heavier CI system is justified at current scope, consistent with the "avoid unnecessary complexity" reasoning behind the single-frontend-app architectural decision (Section 9.4).

### 33.5 Action Items Before Production
1. Provision staging and production hosts/infrastructure (Section 32.3 dependency).
2. Write the actual CI/CD pipeline configuration described in Section 33.2.
3. Confirm the database migration command used by CI/CD is the non-interactive, automation-safe variant — the interactive/development variant can prompt and is not safe for automation.

---

## 34. Logging & Monitoring

### 34.1 Current Logging Implementation
The backend uses the framework's built-in logger exclusively — no third-party structured logging library is installed. Log output goes to console (stdout/stderr) only, in the framework's default human-readable format, not structured JSON.

| Source | What it logs |
|---|---|
| Application bootstrap | Resolved CORS origins, listening port |
| Message-broker connection lifecycle | Connect, publish, disconnect/reconnect |
| Rental polling job | Each poll cycle's outcome (code found / still waiting / rental expired) |
| Provider router | Active-provider selection decisions |
| Provider adapter | Outbound provider API call failures |

No request-level access logging (method, path, status, latency per HTTP request) is implemented.

### 34.2 What Is Not Implemented
- **Structured/JSON logging** — all log lines are plain text, not machine-parseable without a regular expression.
- **Centralized log aggregation** — logs currently only exist as local container log output, lost on container recreation.
- **Metrics/Application Performance Monitoring** (request rate, error rate, latency percentiles, queue depth) — no metrics exporter, no dedicated metrics endpoint, no APM agent is wired into any component.
- **Alerting** — no threshold-based alert (error-rate spike, queue backlog, provider balance low) exists; the admin overview's provider health field is the only "health" signal, and it is pull-based (an admin must look), not push-based (nothing pages anyone).
- **Distributed tracing** — not implemented; not currently justified given the modular-monolith architecture (Section 9.3) for most request paths.

### 34.3 Health Check
The health endpoint (API-070) returns a static "ok" response unconditionally once the process is up — it does **not** verify database, cache, or broker connectivity. A backend process that is running but has lost its database connection would still report healthy. `Clarification Required (C-18)`: confirm whether a deeper health check (verifying dependency connectivity) is required before production.

### 34.4 Audit Trail (Distinct From Operational Logging)
Business-level audit logging **is** implemented and is durable, unlike the console logging above: every admin state-changing action writes a permanent, queryable database row (Section 20.16, BR-050/BR-051) — distinct from the ephemeral console logging described in Section 34.1–34.2.

### 34.5 Recommendations
- Ship container output to a log-aggregation service before production — without it, incident investigation is limited to whatever log lines still exist in a running container's buffer.
- Add a deep health-check variant (checking database/cache/broker) for an orchestrator's readiness probe, keeping the existing shallow check as a lightweight liveness check.
- Add basic request logging (method, path, status, duration) — currently the only way to know a request even happened is if it triggered one of the specific log lines in Section 34.1.
- Define alert thresholds once real traffic exists (e.g. provider balance below a floor, webhook signature-failure rate above a threshold per hour) — deferred here since no target values are approved (mirrors NFR-009).

---

## 35. Backup & Disaster Recovery

### 35.1 Current State (Honest Baseline)
In local development, PostgreSQL data lives in a single named storage volume on one machine, with **no backup process at all**. If that volume is lost, every user, balance, and rental record is gone. This is acceptable for local development, not for production — the plan below is required before the production database holds real user balances.

### 35.2 What Needs Backing Up

| Store | Contains | Backup priority |
|---|---|---|
| PostgreSQL | Users, balances, rentals, transactions, services, provider accounts, admin audit log | **Critical** — the system of record. Financial data lives only here. |
| Redis | The rental-polling job queue | Low — losing this mid-flight means some active rentals stop polling and simply expire (no charge, per BR-002) rather than resolve — annoying, not catastrophic. Not worth backing up; worth alerting on if it goes down. |
| RabbitMQ | The "code received" domain event for the push-notification consumer | Low — a missed event means a missed (not-yet-functional) push notification, not a missed charge or a data-loss event. Not backed up. |
| Application code / container images | — | Covered by version control and a container registry, not a backup concern here. |

**Conclusion: PostgreSQL is the only store requiring a real backup strategy.**

### 35.3 Backup Schedule & Retention (Target for Production)
- **Frequency**: automated daily full logical database dump, at a low-traffic hour.
- **Retention**: 30 daily backups plus 12 monthly backups (keep the first successful backup of each month for a year), then age out.
- **Storage**: uploaded to off-host object storage immediately after each dump — a backup living on the same server as the database it backs up does not survive that server's failure.
- **Encryption**: backups encrypted at rest, since they contain user emails, balances, and transaction history.

### 35.4 Restore Procedure
1. Provision (or reuse) a matching PostgreSQL instance.
2. Pull the target backup file from object storage.
3. Restore into a **freshly created** database — never restore over a live database without first confirming this is an intentional disaster-recovery event, not an accidental overwrite.
4. Run the migration tool in its deploy mode to confirm the restored schema matches the current migration history (catches the case where the backup predates a since-applied migration).
5. Point the database connection string at the restored instance, redeploy the backend, and run the smoke test (Section 37).

### 35.5 Restore Testing
A backup nobody has ever restored is a hope, not a plan. **Schedule a monthly restore drill**: pull the latest backup, restore it into a throwaway staging database, and verify the restore completes without error, row counts on the users and transactions tables are sane (not zero, not obviously truncated), and a test login against the restored data succeeds. Log the result of each drill (date, backup tested, pass/fail) — this log is itself evidence the disaster-recovery plan works.

### 35.6 Recovery Objectives

| Metric | Target |
|---|---|
| Recovery Point Objective (max acceptable data loss) | 24 hours (one daily backup cycle). If unacceptable once real transaction volume exists, move to continuous write-ahead-log archiving / point-in-time recovery instead of daily dumps. |
| Recovery Time Objective (max acceptable downtime) | A few hours — bounded mostly by how fast a fresh database instance can be provisioned and the backup restored. |

### 35.7 Disaster Scenarios Covered
- **Database corruption or accidental data deletion** (e.g. a bad admin balance-adjustment script, a botched migration) → restore from the most recent pre-incident backup.
- **Host/server total loss** → provision new infrastructure, restore from off-host backup, redeploy application containers against it.
- **Deploy-time schema migration failure** → covered by the rollback strategy in Section 32.8 (application-level rollback, not a full disaster-recovery event).

### 35.8 Action Items Before Production
1. Stand up the automated daily backup-to-object-storage pipeline.
2. Put the first monthly restore drill on the calendar the same week the production database goes live — not "eventually."

---

## 36. Performance & Scalability

### 36.1 Current Performance Characteristics (Verified)

| Aspect | Current behavior |
|---|---|
| Rental status polling | Server-side, ~3-second interval per active rental (BR-013), implemented as a self-re-enqueuing job (not a fixed cron sweeping every rental at once). |
| Database access pattern | Direct queries per request; no caching layer is implemented anywhere in the backend. |
| List endpoint result sizes | Fixed caps, no pagination (Section 15.8, C-09). |

### 36.2 Database Indexing
Two explicit indexes exist in the schema (Section 13): a composite index on `rentals(userId, status)` — supports the concurrency-limit count query and per-user rental listing — and a composite index on `transactions(userId, createdAt)` — supports the wallet-history query. No other explicit indexes are defined beyond the implicit ones on primary keys and unique fields.

### 36.3 Pagination
**Not implemented on any endpoint** (Section 15.8, C-09). This is the most significant near-term scalability gap: once user count or transaction volume grows meaningfully past the current fixed-window sizes, the admin list endpoints in particular (currently capped at 200 rows) will silently truncate rather than paginate.

### 36.4 Caching
**Not implemented.** No cache layer, no HTTP cache headers on any API response. Redis is used exclusively for the job queue today, not as a cache. `Clarification Required (C-13)`: confirm whether the public services listing (read-heavy, changes infrequently) should be cached, and to what expiry, once real traffic volume exists.

### 36.5 Queue / Background Processing
Implemented via the job queue (rental-status polling) and the message broker (domain event publishing). Both are architecturally justified as separate tools for separate problems (Section 9.5) rather than overlapping responsibilities.

### 36.6 API Optimization
- Response shapes are hand-mapped, not raw database rows, keeping payloads minimal.
- No N+1 query pattern is apparent in the current service methods — list queries fetch their one level of needed relations in a single query rather than looping per-row queries.

### 36.7 Frontend Optimization
- Server-side data fetch for most read paths (no client-side loading spinner needed for initial render) plus same-origin Route Handlers for authenticated mutations (Section 11.6).
- The dashboard's live rental table polls its own backend-for-frontend route every 3 seconds, matching the backend's own polling cadence — a simple, working approach for current expected concurrency, not yet optimized (no push mechanism exists to eliminate client-side polling — Section 19.7).

### 36.8 Database Optimization
Beyond the two composite indexes (Section 36.2), no query-plan analysis or additional optimization work has been performed — not yet justified at current data volume.

### 36.9 Horizontal / Vertical Scaling
The backend is a single deployable (a modular monolith, Section 9.3) — an intentional, documented choice matched to current team size and traffic. No horizontal-scaling configuration (multiple backend replicas behind a load balancer, cache/broker clustering) has been set up or tested. `Clarification Required (C-14)`: no approved target for concurrent users, rentals per minute, or transaction volume exists yet (NFR-009) — without one, it is not possible to state with confidence at what point the current architecture would need to scale out.

### 36.10 Recommendations
- Add pagination to the identified list endpoints before real production data volume accumulates, to avoid a silent-truncation failure mode.
- Once a caching requirement is confirmed, Redis is already present in the stack and is the natural choice — no new infrastructure component would be needed.
- If live-polling load becomes a measured problem, consider a push mechanism for rental-status updates, replacing client-side polling — this is a frontend-only change, no backend contract change required, since the backend already computes state changes it currently just doesn't push.

---

## 37. Production Readiness

Run through this in order before the first (and every) production deployment. Items marked **[BLOCKING]** must not be skipped.

### 37.1 Requirement & Scope Sign-Off
- [ ] The shipped scope matches Section 2's in-scope feature list.
- [ ] Anything descoped or deferred during build is recorded as Phase 2 (Section 2.2), not silently dropped.

### 37.2 Security **[BLOCKING]**
Full detail in Section 20.17. Minimum bar to deploy:
- [ ] CORS restricted to the real frontend origin — confirm the environment variable is actually set to the real domain at deploy time.
- [ ] The session-signing secret is a real, random, rotated value — identical between backend and frontend, never a development default.
- [ ] Every other secret (database credentials, payment-gateway keys, provider API keys, admin email list) is set to real production values, sourced from a secret manager.

### 37.3 Database **[BLOCKING]**
- [ ] Production database instance provisioned, reachable only from the application's network (not publicly exposed).
- [ ] The migration tool's non-interactive deploy mode run against it.
- [ ] A backup taken **immediately before** running migrations (Section 35) — this is what you'd restore from if the migration itself goes wrong.
- [ ] The automated daily backup pipeline is live before, not after, real user data starts accumulating.

### 37.4 Infrastructure & Domain
- [ ] Production-mode container images exist and are what's actually deployed — the development-mode images (Section 32.2) must not reach production.
- [ ] Domain and DNS pointed at the production host.
- [ ] TLS certificate issued and auto-renewing.
- [ ] Reverse proxy routes traffic to the frontend and backend correctly, consistent with the configured public backend URL.
- [ ] Firewall allows only the necessary ports; database/cache/broker are not publicly reachable.

### 37.5 Application Connectivity Smoke Checks
- [ ] Frontend can reach the backend at both its internal (server-side) and public (browser-side) URLs — these are deliberately different values; confirm both resolve correctly in the production topology.
- [ ] Backend can reach PostgreSQL, Redis, and RabbitMQ.
- [ ] The health endpoint and the frontend's homepage both return success from the public domain. **Note**: the health endpoint does not verify dependency connectivity (Section 34.3, C-18) — a passing health check does not by itself prove database/cache/broker are reachable; verify those separately.

### 37.6 Core Business Flows — Manual Smoke Test **[BLOCKING]**
Run against production immediately after deploy, using a real (or clearly-marked test) account:
- [ ] Sign up → session established → lands on the dashboard.
- [ ] Log in with that account.
- [ ] A non-admin visiting an admin route is redirected (role enforcement still active).
- [ ] Rent a number for a seeded/active service → status updates to received with a code within the expected polling window → balance debited by exactly the service's price (BR-001).
- [ ] Wallet: initiate a deposit (confirm the payment address is returned — a real end-to-end crypto payment doesn't need to complete for a smoke test, but the call must succeed).
- [ ] Admin: log in as an admin account, confirm the overview loads real stats, confirm the users/services screens are reachable and only reachable by this account.
- [ ] Legacy API: exercise `getBalance` and `getNumber` with a freshly generated API key.

### 37.7 Payments
- [ ] The payment gateway's webhook callback URL points at the real public webhook address — cannot be a local-only address in production.
- [ ] A real (small-value) end-to-end crypto deposit has been tested at least once against production before announcing launch, not just the API-level smoke test in Section 37.6.

### 37.8 Monitoring & Alerting
- [ ] Application logs are being collected somewhere durable — not just local container output, which is lost on container recreation (Section 34.5).
- [ ] Basic uptime monitoring on the public domain and health endpoint.
- [ ] Someone is actually watching the first 24–48 hours of logs/alerts after launch, not just automated monitoring with no human attached.

### 37.9 Rollback Readiness
- [ ] The previous release's image tags are still available to redeploy (Section 32.8).
- [ ] The pre-migration backup from Section 37.3 is confirmed restorable (not just "taken") — see the restore-drill process in Section 35.5.

### 37.10 Testing Coverage Bar
- [ ] The 21 existing unit tests (Section 27) still pass against the release build.
- [ ] The remaining priority test coverage (Section 26.3, items 3–5) is at least tracked as a known gap, not forgotten, if not yet closed by first launch.

### 37.11 Post-Deploy
- [ ] Re-run the Section 37.6 smoke test against the live public domain (not just internally) after DNS/TLS is fully live.
- [ ] Announce/launch only after Section 37.6 and Section 37.7 both pass cleanly.

### 37.12 Outstanding Clarifications That Should Be Resolved Before Launch
The following clarification points, raised across this document, represent business or scope decisions this checklist cannot resolve on its own — confirm each is either resolved or consciously accepted as an open risk before launch: C-09 (pagination), C-10 (email verification/password reset), C-11 (refresh-token model), C-12 (CSRF), C-15/C-16 (provider retry, deposit reconciliation), C-17 (notification scope), C-25/C-26 (hosting target, zero-downtime requirement). Full list: Section 42.

---

## 38. Maintenance & Support

### 38.1 Bug Fixing (Post-Production)
Follows the same lifecycle as Section 28.4, with one addition: a production bug affecting money movement or security (Critical severity, Section 28.2) is fixed and deployed via the hotfix path (Section 29.4 rule 8), never queued into the normal `dev` release cadence.

### 38.2 Ongoing Monitoring
Per Section 34's action list — once implemented, routine monitoring review (log scan, alert-threshold check, provider balance check) should occur on a defined cadence. `Clarification Required`: no specific cadence (daily/weekly) has been agreed; noted as the same class of gap as Section 42's C-27 (review cadence).

### 38.3 Updates & Feature Changes
Any change to an existing requirement, business rule, schema, API, role, or security behavior must follow the Change Management process (Section 39) — this includes updating this document itself in the same change, not as a deferred follow-up.

### 38.4 Security Patches
Dependency updates (framework, libraries) should be applied on a regular cadence, not only reactively after a known vulnerability is publicized — `Recommendation` (Section 43), since no automated dependency-vulnerability scanning is currently integrated into the workflow (a related gap to Section 33's "no CI/CD yet" baseline).

### 38.5 Database Maintenance
Beyond the backup/restore cycle (Section 35), no routine database-maintenance task (e.g. periodic `VACUUM`/statistics refresh scheduling beyond PostgreSQL's own autovacuum defaults) has been separately defined — not yet justified at current data volume; revisit alongside Section 36.9's scaling trigger.

### 38.6 Support Process
`Clarification Required`: no formal end-user support channel/process (ticketing system, support email SLA) is defined in this document — out of this document's technical scope unless the business raises it as a system requirement (e.g. an in-app support form, which does not currently exist).

### 38.7 Documentation Updates
Every maintenance action that touches a requirement, business rule, schema, API, or role must update the corresponding section of this document in the same change — this is the single Section 39 rule restated here for visibility at the point where maintenance work actually happens.

---

## 39. Change Management

### 39.1 Purpose
This section defines how this document — the single source of truth for the whole project — is kept accurate as the system evolves. Without this process, documentation drifts from the real implementation and stops being trustworthy, which is exactly the failure mode this document's own governing rule (front matter, and repeated throughout) was written to prevent.

### 39.2 Source of Truth Hierarchy
1. **Approved business logic and requirements** (Sections 5, 7) are the final source of truth for *what the system should do* — no future update to this document may silently redefine them.
2. **The actual codebase** is the source of truth for *what the system currently does* — every technical section in this document (13, 15, 16, 12, 11, etc.) reflects the real implementation, and must continue to be updated this way, not from memory or assumption.
3. Where the two diverge — an approved requirement not yet implemented, or an implementation detail with no corresponding approved requirement — this document says so explicitly (a `Clarification Required`, a `TBD`, or an explicit "Not Implemented" status) rather than silently picking one.

### 39.3 When This Document Must Be Updated
A change to any of the following requires updating the corresponding section(s) of this document in the same change, not as a follow-up "someday":

| Change type | Section(s) to update |
|---|---|
| New/changed API endpoint or request field | Section 15, possibly Section 5 |
| New/changed database table or column | Section 13, Section 14 |
| New/changed business rule | Section 7 — **never edit a rule's meaning without confirming it against the approved source; add a new `BR-XXX` rather than silently repurposing an existing one** |
| New/changed user role or permission | Section 4 |
| New/changed screen or route | Section 17, and Section 18/19 as applicable |
| Security-relevant change (auth, secrets, CORS, rate limiting) | Section 20, Section 16 |
| New environment variable | Section 31 |
| New third-party integration | Section 24 |
| Resolving a Clarification | The section(s) containing that `C-XX` marker — replace the marker with the resolved decision, or explicitly note it remains open with the reason |

### 39.4 Traceability ID Stability
`REQ-XXX`, `BR-XXX`, `API-XXX`, `DB-XXX`, `TC-XXX`, `ROLE-XXX`, `RES-XXX`, `NFR-XXX`, and `C-XX` identifiers, once assigned, are **never renumbered or reused for a different meaning** — a removed requirement/rule is marked "Deprecated" or "Removed," not deleted with its number recycled, so historical references don't silently point at something else later.

### 39.5 Change Request → Approval → Development → Testing → Documentation Update
```
Change requested (new/changed requirement, business logic, database,
API, UI, or architecture)
        │
        ▼
Business/Product approval — this document is not authorized to
self-approve a business-logic change; approval must come from the
requirement owner (Section 3, Project Manager / Business Analyst)
        │
        ▼
Development (per Section 29's branch workflow, Section 30's standards)
        │
        ▼
Testing (per Section 26 — new/changed logic in Wallet or Rentals
requires a corresponding test case update, Section 27)
        │
        ▼
Documentation update — the relevant section(s) of THIS document
updated in the same change (Section 39.3), including a new/updated
traceability ID where applicable (Section 39.4)
        │
        ▼
Merge → release (Section 29.4, Section 33)
```

### 39.6 Adding a New Clarification
When a new ambiguity or conflict is discovered, it is assigned the next sequential `C-XX` id and added to Section 42 and the relevant section — it is never resolved by guessing at business intent.

### 39.7 Versioning & Change Log
Version-control commit history on this document is the change log of record — `Recommendation`: if this document grows a wider audience (external stakeholders who don't read commit history), add a "Last Updated / Last Reviewed" line at the top — not implemented now since it would need to be maintained by hand and risks going stale itself if not enforced.

### 39.8 Review Cadence & Ownership
`Clarification Required (C-27)`: no formal review cadence (e.g. "re-verify this document against the codebase quarterly") and no single designated owner for keeping it accurate have been agreed. Until one is set, the practical trigger for review is any of the change types in Section 39.3 — reactive, not scheduled, and may miss silent drift if a code change is made without a corresponding update to this document being remembered.

---

## 40. Traceability Matrix

Shows, for every functional area, the chain **Requirement → Business Logic → UI → API → Database → Test Case**. Legend: `—` = no entry exists at this link in the chain (a genuine gap, not an omission). `N/A` = not applicable for this row.

### 40.1 Authentication & Account

| REQ | Business Rule | UI | API | Database | Test Case |
|---|---|---|---|---|---|
| REQ-001 (signup) | BR-062 (key hashing, related) | `/signup` | API-001 | DB-001 | — |
| REQ-002 (login) | BR-060, BR-061 | `/login` | API-002 | DB-001 | TC-023 (planned) |
| REQ-003 (get profile) | — | `/profile` | API-003 | DB-001 | — |
| REQ-004 (refresh) | — | N/A (background) | API-004 | DB-001 | — |
| REQ-005 (API key regen) | BR-062 | `/profile` | API-005 | DB-001 | TC-025 (planned) |
| REQ-006 (reject banned login) | BR-061 | `/login` | API-002 | DB-001 | TC-024 (planned) |
| REQ-007 (TBD — email verification) | — (C-10) | `/signup` (no-op) | — | — | — |
| REQ-008 (TBD — password reset) | — (C-10) | `/forgot-password`, `/reset-password` (stub) | — | — | — |

### 40.2 Rentals (Core Feature)

| REQ | Business Rule | UI | API | Database | Test Case |
|---|---|---|---|---|---|
| REQ-010 (rent a number) | BR-020, BR-021, BR-031 | `/dashboard` | API-010 | DB-005, DB-004 | TC-018 |
| REQ-011 (area/carrier filters) | BR-020 (step 5, provider passthrough) | `/dashboard` | API-010 | DB-005 | — |
| REQ-012 (max price) | BR-020 (step 2) | `/dashboard` | API-010 | DB-005 | TC-014 |
| REQ-013 (reject unknown/inactive service) | BR-020 (step 1) | `/dashboard` | API-010 | DB-002 | TC-012, TC-013 |
| REQ-014 (reject insufficient balance) | BR-020 (step 3) | `/dashboard` | API-010 | DB-001, DB-005 | TC-015 |
| REQ-015 (reject over concurrency limit) | BR-020 (step 4), BR-022 | `/dashboard` | API-010 | DB-005 | TC-016 |
| REQ-016 (list rentals) | — | `/dashboard`, `/history` | API-011 | DB-005, DB-006 | — |
| REQ-017 (cancel rental) | BR-012 | `/dashboard` | API-012 | DB-005 | TC-019, TC-020, TC-021 |
| REQ-018 (auto status polling) | BR-013, BR-014 | N/A | N/A (background job) | DB-005, DB-006 | — |
| REQ-019 (charge only on receipt) | BR-001 | `/dashboard` (via balance) | N/A (background job) | DB-005, DB-007 | TC-018 |
| REQ-020 (expire with no charge) | BR-002, BR-014 | `/dashboard` | N/A (background job) | DB-005 | — |

### 40.3 Wallet

| REQ | Business Rule | UI | API | Database | Test Case |
|---|---|---|---|---|---|
| REQ-030 (balance + history) | — | `/wallet` | API-023 | DB-001, DB-007 | TC-001 |
| REQ-031 (initiate deposit) | BR-041 (a–b) | `/wallet` | API-020 | DB-008 | — |
| REQ-032 (credit on webhook confirm) | BR-041 (c, g) | N/A (system callback) | API-021 | DB-001, DB-007, DB-008 | TC-011 |
| REQ-033 (webhook idempotency) | BR-041 (e) | N/A | API-021 | DB-008 | TC-009 |
| REQ-034 (transfer, opt-in gated) | BR-042 (a), BR-043 | `/wallet` | API-022 | DB-001, DB-007 | TC-002, TC-006 |
| REQ-035 (reject self-transfer) | BR-042 (b) | `/wallet` | API-022 | DB-001 | TC-003 |
| REQ-036 (reject over-balance transfer) | BR-042 (c) | `/wallet` | API-022 | DB-001 | TC-004 |
| REQ-037 (reject unknown recipient) | BR-042 (d) | `/wallet` | API-022 | DB-001 | TC-005 |
| REQ-038 (TBD — invoice PDF) | — | — | — | — | — |

### 40.4 Services Catalog

| REQ | Business Rule | UI | API | Database | Test Case |
|---|---|---|---|---|---|
| REQ-040 (public list) | — | `/`, `/pricing`, `/dashboard` (service picker) | API-030 | DB-002 | — |
| REQ-041 (admin create service) | BR-051 | `/admin/services` | API-050 | DB-002, DB-004 | TC-027 (planned) |
| REQ-042 (admin update service) | — | `/admin/services` | API-051 | DB-002 | — |
| REQ-043 (TBD — suggest-a-service) | — | — | — | — | — |

### 40.5 Admin Operations

| REQ | Business Rule | UI | API | Database | Test Case |
|---|---|---|---|---|---|
| REQ-050 (admin overview) | — | `/admin` | API-053 | DB-001, DB-005, DB-003 | — |
| REQ-051 (list users) | — | `/admin/users` | API-056 | DB-001 | — |
| REQ-052 (adjust/ban/limit user) | BR-050, RES-001 | `/admin/users` | API-052 | DB-001, DB-007, DB-012 | TC-026 (planned) |
| REQ-053 (list/toggle providers) | BR-030 | `/admin/providers` | API-057, API-058 | DB-003 | — |
| REQ-054 (view all transactions) | — | `/admin/payments` | API-054 | DB-007 | — |
| REQ-055 (audit log every admin action) | BR-050, BR-051 | (no viewer UI — see C-28) | (side effect of API-050/051/052/058) | DB-012 | — |

### 40.6 Legacy / Automation API

| REQ | Business Rule | UI | API | Database | Test Case |
|---|---|---|---|---|---|
| REQ-060 (sms-activate-compatible endpoint) | BR-070, BR-071 | `/api` (developer docs) | API-060 | DB-001, DB-002, DB-004, DB-005, DB-006 | TC-030 (planned) |
| REQ-061 (shared logic, no duplication) | (structural, Section 12.3) | — | API-060 (dispatches to shared service logic) | — | TC-028 (planned) |

### 40.7 Public Website

| REQ | Business Rule | UI | API | Database | Test Case |
|---|---|---|---|---|---|
| REQ-070 (public pages) | — | `/`, `/pricing`, `/login`, `/signup`, `/contact`, `/privacy-policy`, `/terms` | API-030 (pricing only) | DB-002 | — |
| REQ-071 (redirect unauth from client/admin) | — | all `(client)`/`(admin)` routes | N/A (frontend-only) | — | — |
| REQ-072 (redirect non-admin from admin) | RES-001 (backend), route-gating (frontend) | all `(admin)` routes | N/A | — | — |

### 40.8 Non-Functional Requirements

| NFR | Verified by |
|---|---|
| NFR-001 (3s polling) | BR-013 (Section 7.2); Section 36.1 |
| NFR-002 (provider abstraction) | Section 9.2, Section 24.2 |
| NFR-003 (server-side authz) | Section 16.4, Section 20.3 |
| NFR-004 (integer cents) | Section 13.1, Section 30.3 |
| NFR-005 (self-contained containerized stack) | Section 29.7 |
| NFR-006 (atomic transactions) | BR-041(g), BR-043; TC-006, TC-011 |
| NFR-007 (business logic in service layer) | Section 12.3; verified by REQ-061 |
| NFR-008 (TBD — response-time SLO) | Unresolved — Section 6 |
| NFR-009 (TBD — capacity target) | Unresolved — Section 36.9 (C-14) |

### 40.9 Role → Access Cross-Reference
See Section 4 for the full permission matrix (`ROLE-001` through `ROLE-004`, `RES-001` through `RES-006`). Every `REQ` row above carries its "Access" role from Section 5, which maps 1:1 onto these role IDs.

### 40.10 How to Use This Matrix
- To find everything relevant to a single requirement: locate its `REQ-XXX` row above and follow each populated cell to the named section.
- To find what a piece of functionality actually implements: search the relevant section (7 for rules, 15 for endpoints, 13–14 for schema) — every rule and endpoint in this document traces back to the real implementation, not an assumption.
- To find what is still undecided: Section 42 is the single list of every open business/technical decision raised across this document — nothing in this document resolves a `C-XX` on its own; each requires an explicit decision from the business (Section 39.2, Section 39.6).

---

## 41. Glossary

| Term | Meaning |
|---|---|
| Rental | A time-boxed lease of a phone number for one service, tracked from `WAITING` through a terminal status. |
| OTP | One-Time Password / one-time verification code — the SMS content a rental exists to receive. |
| Wallet | A user's balance plus their append-only transaction ledger. |
| Ledger / Transaction | An immutable record of one balance-affecting event; never updated or deleted after creation (BR-040). |
| Service | A rentable "thing" (e.g. a specific messaging platform's OTP flow) with its own retail price, mapped to one wholesale provider offering. |
| Provider / Wholesale Provider | The external, third-party source of actual phone numbers and delivered codes. |
| Provider Abstraction Layer | The common interface every provider integration implements, so the rest of the system never depends on a specific provider's API shape (Section 9.2, 24.2). |
| Legacy API / Automation API | The `sms-activate`-compatible, API-key-authenticated endpoint for programmatic rental (Section 15.6). |
| Session Token | The signed credential (JWT) proving an authenticated identity; delivered via an httpOnly cookie, never exposed to client-side JavaScript (Section 16.3). |
| API Key | A separate, high-entropy credential authenticating only the legacy API, distinct from a session token (RES-006). |
| BR (Business Rule) | A uniquely-numbered, precisely-scoped statement of approved system behavior (Section 7). |
| REQ (Requirement) | A uniquely-numbered functional capability the system must provide (Section 5). |
| NFR (Non-Functional Requirement) | A quality attribute the system must exhibit (performance, security, etc. — Section 6). |
| TC (Test Case) | A uniquely-numbered, concrete verification of one requirement's behavior (Section 27). |
| Clarification Required (`C-XX`) | An explicitly flagged open decision this document does not resolve on its own (Section 42). |
| Recommendation | A suggested improvement that does not alter any approved requirement or business rule unless separately approved (Section 43). |
| Pay-on-Receipt | The core business model: a user is charged only upon confirmed code receipt, never at rental creation (BR-001). |
| Concurrency Limit | The maximum number of simultaneously `WAITING` rentals a single user account may hold (default 20, BR-022). |
| Modular Monolith | A single deployable backend process internally divided into distinct modules, as opposed to independently-deployed microservices (Section 9.3). |
| Route Group | A Next.js file-system grouping mechanism used here to separate the public, client, and admin audiences within one application (Section 9.4, 11.1). |
| Idempotency | A property of an operation whereby performing it more than once has the same effect as performing it once — critical to the deposit-webhook handling (REQ-033). |

---

## 42. Open Issues / Clarifications

Nothing in this section was invented — each item is an ambiguity, gap, or undecided point discovered while documenting the already-implemented system, presented for a business decision rather than resolved by assumption.

| ID | Topic | Raised in |
|---|---|---|
| C-01 | `FINISHED` rental status never set by any code path | Section 7.2 |
| C-02 | No automatic multi-provider failover | Section 7.4 |
| C-03 | `RENTAL_REFUND` / `REFERRAL_COMMISSION` transaction types unused | Section 7.5 |
| C-04 | Ban check only at login, not per-request for session-token requests | Section 7.7 |
| C-05 | No admin-management UI (adding/removing admins) | Section 4.4 |
| C-06 | No Super Admin / Staff intermediate role | Section 4.4 |
| C-07 | Logout does not invalidate the session token server-side | Section 16.10 |
| C-08 | No scheduled/exportable reporting workflow | Section 8.9, Section 18.8 |
| C-09 | No pagination on any list endpoint | Section 15.8 |
| C-10 | Email verification / password reset not implemented | Section 16.5 |
| C-11 | Sliding-session model vs. true refresh-token pair | Section 16.7 |
| C-12 | `sameSite: lax` alone vs. explicit CSRF token | Section 20.7 |
| C-13 | Whether the public services listing should be cached | Section 36.4 |
| C-14 | No approved concurrent-user/throughput target | Section 36.9 |
| C-15 | No retry/backoff policy for provider transient failures | Section 24.3 |
| C-16 | No reconciliation process for a missed deposit webhook | Section 24.4 |
| C-17 | No approved notification event/channel specification | Section 23.5 |
| C-18 | Health endpoint does not check dependency connectivity | Section 34.3 |
| C-19 | No formal design-file deliverable | Section 17.4 |
| C-20 | No accessibility standard/audit performed | Section 17.4 |
| C-21 | No admin UI for provider account creation/priority editing | Section 18.4 |
| C-22 | No standardized frontend error-display convention | Section 22.3 |
| C-23 | Whether relaxed backend lint rules should tighten to errors | Section 30.2 |
| C-24 | No formal bug-tracking tool or adopted severity/priority standard | Section 28.1, 28.3, 28.7 |
| C-25 | No hosting provider/platform chosen yet | Section 32.3 |
| C-26 | Whether zero-downtime deploys are a launch requirement | Section 32.5 |
| C-27 | No agreed documentation review cadence or owner | Section 39.8 |
| C-28 | No admin-log viewer UI (audit trail is write-only from the interface) | Section 5.5 (REQ-055), Section 40.5 |
| C-29 | The admin panel's provider active/inactive toggle (API-058) has no effect on which adapter actually serves rentals — selection is solely the `PROVIDER_MODE` environment variable, read once at boot. This is a discrepancy between the admin UI's implied behavior and the actual routing mechanism, discovered while integrating a second real provider (Section 24.6) | Section 7.4 (BR-030), Section 18.4, Section 24.5 |
| C-30 | Tell A Bot's real service-code-to-price mapping (`provider_service_map` rows) is not seeded — it requires calling Tell A Bot's own `list_services` action against a real, funded account, which does not exist yet. No mapping has been fabricated | Section 24.6 |
| C-31 | Whether Tell A Bot's US-numbers-only coverage is acceptable as a secondary provider, or whether non-US coverage is a requirement this integration must also satisfy | Section 24.6 |

**None of these are resolved by this document.** Each requires an explicit decision from the Project Manager / Business Analyst / business owner (Section 3) before the corresponding section can move from "documented gap" to "closed."

---

## 43. Recommendations

Every item below is a suggested technical improvement or optional consideration. **None of them alters any approved requirement or business rule** — they are not to be implemented as if they were approved scope; each would need to go through the Change Management process (Section 39) before becoming binding.

1. **Balance-guard on rental charge** (relates to REQ-019): consider whether a user's balance dropping below a rental's locked-in cost between creation and code-receipt (via a separate admin adjustment) should block the automatic charge — currently it does not, and the charge proceeds regardless, which can result in a negative balance. This is current, working behavior, not a defect; flagged only as something the business may want to make a deliberate decision about.
2. **Provider choice on service creation** (relates to REQ-041, BR-051): consider allowing an admin to choose a specific provider mapping at service-creation time, rather than always the current lowest-priority active provider.
3. **Retry/backoff policy** for the wholesale provider (C-15) and a **reconciliation job** for missed deposit webhooks (C-16) — both would reduce operational risk without changing any user-facing business rule.
4. **Push-send implementation**: the event plumbing already exists (Section 23); the remaining work is only the actual provider-send call, once the notification specification (C-17) is approved.
5. **Idempotency key** for the push consumer, added before wiring a real push send, to guard against the message broker's at-least-once redelivery causing duplicate notifications.
6. **Pagination** on the identified list endpoints (C-09) before real production data volume accumulates.
7. **Caching** the public services listing (C-13) once Redis's role is confirmed acceptable to extend beyond the job queue.
8. **Push/SSE-based rental status delivery**, replacing client-side polling on the dashboard, if polling load ever becomes a measured problem — a frontend-only change requiring no backend contract change.
9. **A global exception filter and request-level logging**, once basic centralized logging is stood up, so every non-2xx response is captured in one place rather than only the subset of errors specific services happen to log today.
10. **A deep health-check variant** (verifying database/cache/broker connectivity) for use by a deployment orchestrator's readiness probe, alongside the existing shallow liveness check.
11. **Tightening the backend's relaxed lint rules** (C-23) to hard errors once more than one developer regularly works in the codebase.
12. **A lightweight issue tracker** (even a simple running log, if a full tool is out of scope) once QA moves beyond a single developer verifying their own work.
13. **A written PR checklist / Definition of Done**, formalizing the currently-observed-but-unwritten pattern: implement → verify against a running instance → fix any surfaced bugs → add/extend tests for the highest-business-risk logic touched → commit on the correct branch → merge → sync sibling branches.
14. **Automated dependency-vulnerability scanning**, integrated once CI/CD exists (Section 33), to catch known-vulnerable packages proactively rather than only reactively.
15. **A CI check flagging (not blocking) a pull request that touches a controller file or the database schema without a corresponding update to this document** — a visible reminder supporting Section 39's change-management process, not a hard gate (which would be too blunt for the many changes that don't need a documentation update).
16. **Make the admin provider-toggle (API-058) actually control routing**, once C-29 is resolved — either by having `ProviderRouterService` read `ProviderAccount.isActive`/`priority` from the database instead of (or in addition to) `PROVIDER_MODE`, or by relabeling the admin toggle so it doesn't imply a live effect it doesn't have. Either fixes the current mismatch between what the UI suggests and what the code does; picking which is a product decision, not a technical one.
17. **Build a re-verification step before trusting Tell A Bot's webhook** (Section 24.6): call `read_sms` to confirm a code is genuinely present before crediting/displaying it to a user, rather than trusting the unauthenticated webhook payload outright — this would let the integration adopt the provider's own recommended push model without inheriting its lack of signature verification.
18. **Query Tell A Bot's `list_services` once real account credentials exist**, to build the real `provider_service_map` rows (closing C-30) with actual service names, prices, and availability rather than guessed values.

---

## 44. Final Project Checklist

A complete end-to-end checklist verifying every major area covered in this document. This is the single checklist a Project Manager or release owner can run through, top to bottom, to confirm the project is genuinely ready.

### Requirement
- [ ] Every `REQ-XXX` in Section 5 reflects actual, verified system behavior (or is explicitly marked TBD).
- [ ] Every `NFR-XXX` in Section 6 has been reviewed; TBD items (NFR-008, NFR-009) are either resolved or consciously accepted as open.

### Business Logic
- [ ] Every `BR-XXX` in Section 7 has been reviewed against the current codebase and still holds true.
- [ ] No business rule has been altered by this document — Section 7 was extracted from, not imposed onto, the implementation.

### Design
- [ ] Section 9's architecture still matches the deployed system.
- [ ] Section 10's technical stack list still matches actual dependencies in use.

### UI/UX
- [ ] Every screen in Section 17 has been reviewed; every stub screen still renders its deferred-status message rather than appearing broken.
- [ ] C-19 (design-file deliverable) and C-20 (accessibility standard) are resolved or consciously deferred.

### Database
- [ ] Every table in Section 13 matches the current schema exactly.
- [ ] Indexes (Section 36.2) are present as documented.

### ERD
- [ ] Section 14's relationships and cardinalities match the current schema's foreign keys and unique constraints.

### Frontend
- [ ] Section 11's structure, data-fetching pattern, and auth-handling description match the current frontend codebase.

### Backend
- [ ] Section 12's module list and layering convention match the current backend codebase.

### API
- [ ] Every endpoint in Section 15 matches its actual method, path, request/response shape, and error set.
- [ ] C-09 (pagination) is resolved or consciously deferred.

### Authentication
- [ ] Section 16's session model, RBAC mechanics, and API-key model match the current implementation.
- [ ] C-10 (email verification/password reset) and C-11 (refresh-token model) are resolved or consciously deferred.

### Security
- [ ] Every item in Section 20.17's consolidated action list is closed.
- [ ] C-12 (CSRF) is resolved or consciously deferred.

### Testing
- [ ] All 21 implemented test cases (Section 27.1–27.2) pass.
- [ ] Section 26.3's remaining priority-3/4/5 coverage is either closed or explicitly tracked as an accepted gap.

### QA
- [ ] No open Critical-severity bug remains (Section 28.2).
- [ ] C-24 (bug-tracking tool/standard) is resolved or consciously deferred.

### Deployment
- [ ] Production-mode container images exist for every component (Section 32.2).
- [ ] The full deployment sequence (Section 32.4) has been executed successfully at least once against staging.
- [ ] C-25 (hosting target) and C-26 (zero-downtime requirement) are resolved.

### CI/CD
- [ ] The pipeline described in Section 33.2 is live and gating merges.

### Monitoring
- [ ] Centralized log collection is live (Section 34.5).
- [ ] Uptime monitoring on the public domain and health endpoint is live.
- [ ] C-18 (deep health check) is resolved or consciously deferred.

### Backup
- [ ] The automated daily backup pipeline is live (Section 35.3).
- [ ] At least one successful restore drill has been performed and logged (Section 35.5).

### Documentation
- [ ] This document has been reviewed end-to-end against the current codebase immediately before release sign-off.
- [ ] Every `C-XX` in Section 42 has been reviewed by the business owner — resolved, or explicitly accepted as an open risk for this release.

### Production
- [ ] Section 37 (Production Readiness) is fully checked off, including both **[BLOCKING]** sections.
- [ ] The Section 37.6 core-business-flow smoke test has passed against the live public domain.

### Maintenance
- [ ] Section 38's post-launch bug-fixing, monitoring-review, and update processes are understood by whoever holds on-call/maintenance responsibility.
- [ ] C-27 (documentation review cadence/ownership) is resolved.

---

**End of Document.** This file is the complete, single-source-of-truth documentation for the odoSMS project, covering Sections 1 through 44 as specified. Every business rule and requirement herein reflects the already-approved, implemented system; every open question is recorded in Section 42 rather than resolved by assumption; every non-blocking improvement idea is recorded in Section 43 without being treated as approved scope.

