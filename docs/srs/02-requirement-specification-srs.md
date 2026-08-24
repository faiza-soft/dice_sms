# 02 — Requirement Specification (SRS)

Every requirement below is verified against the implemented system unless marked otherwise. "Access" column uses role IDs from `04-user-roles-permissions.md` (GUEST, USER, ADMIN, API-USER).

## 2.1 Functional Requirements

### Authentication & Account

| ID | Requirement | Access |
|---|---|---|
| REQ-001 | System shall allow a guest to register with email + password (minimum 8 characters). | GUEST |
| REQ-002 | System shall allow a registered user to log in with email + password, receiving a session (JWT in an httpOnly cookie). | GUEST |
| REQ-003 | System shall allow an authenticated user to retrieve their own profile (email, balance, role, rental limit, referral code). | USER, ADMIN |
| REQ-004 | System shall allow an authenticated user to refresh their session (re-issue a JWT from a still-valid session). | USER, ADMIN |
| REQ-005 | System shall allow an authenticated user to generate/regenerate an API key for the legacy API. The raw key is shown exactly once. | USER, ADMIN |
| REQ-006 | System shall reject login for a banned account. | GUEST |
| REQ-007 (TBD) | Email verification on signup. **Clarification Required**: not currently implemented — confirm before public launch whether this is mandatory. | — |
| REQ-008 (TBD) | Password reset flow. **Clarification Required**: `/forgot-password` and `/reset-password` pages exist as UI stubs (`docs/WEBSITE_PLAN.md` §5–6) but the backend flow is not implemented. | — |

### Rentals (Core Feature)

| ID | Requirement | Access |
|---|---|---|
| REQ-010 | System shall allow a user to rent a phone number for an active service, given a service code. | USER, API-USER |
| REQ-011 | System shall support optional area-code and carrier filters on a rental request (passed through to the provider, not independently validated). | USER, API-USER |
| REQ-012 | System shall support an optional maximum-price parameter (`maxPriceCents`); a rental shall be rejected if the service's current price exceeds it. | USER, API-USER |
| REQ-013 | System shall reject a rental for an unknown or inactive service. | USER, API-USER |
| REQ-014 | System shall reject a rental if the user's balance is below the service price. | USER, API-USER |
| REQ-015 | System shall reject a rental if the user is at or above their concurrent-active-rental limit (default 20). | USER, API-USER |
| REQ-016 | System shall list a user's own rentals (most recent 50), including live status and any received code. | USER |
| REQ-017 | System shall allow a user to cancel their own rental, only while it is in `WAITING` status. | USER, API-USER |
| REQ-018 | System shall poll the active provider for a rental's status automatically (server-side, ~3-second interval) until it resolves or expires. | (system) |
| REQ-019 | System shall charge the user's balance for a rental **only** upon confirmed code receipt (`RECEIVED` status), never earlier. | (system) |
| REQ-020 | System shall expire a rental with no charge if no code arrives within the service's configured rental window. | (system) |

### Wallet

| ID | Requirement | Access |
|---|---|---|
| REQ-030 | System shall show a user their current balance and their 20 most recent ledger transactions. | USER |
| REQ-031 | System shall allow a user to initiate a crypto deposit for a minimum of $1.00 (100 cents), returning a payment address from the gateway. | USER |
| REQ-032 | System shall credit a user's balance only after the payment gateway's webhook confirms the deposit is `finished`, with signature verification. | (system) |
| REQ-033 | System shall not double-credit a deposit if the gateway's webhook is delivered more than once for the same payment (idempotency). | (system) |
| REQ-034 | System shall allow a user to transfer balance to another user by email, only if the sender's own `transfersEnabled` flag is on. | USER |
| REQ-035 | System shall reject a transfer to the sender's own email. | USER |
| REQ-036 | System shall reject a transfer that exceeds the sender's balance. | USER |
| REQ-037 | System shall reject a transfer to an email with no matching account. | USER |
| REQ-038 (TBD) | Invoice PDF generation for a payment. **Clarification Required**: planned per `docs/DASHBOARD_PLAN.md` §A3 but not yet implemented in the backend. | — |

### Services Catalog

| ID | Requirement | Access |
|---|---|---|
| REQ-040 | System shall publicly list all active services with their current retail price, with no authentication required. | GUEST, USER |
| REQ-041 | System (Admin) shall allow creating a new service with a name, code, retail price, and a mapping to the active provider's native service code and wholesale cost. | ADMIN |
| REQ-042 | System (Admin) shall allow updating a service's price, active status, and multiple-SMS flag. | ADMIN |
| REQ-043 (TBD) | Public "suggest a service" submission form. **Clarification Required**: planned per `docs/WEBSITE_PLAN.md`/`docs/DASHBOARD_PLAN.md` §B2 as Phase 2, not implemented. | — |

### Admin Operations

| ID | Requirement | Access |
|---|---|---|
| REQ-050 | System shall show an admin a live overview: total users, active rentals, today's revenue, and the primary provider's balance/health. | ADMIN |
| REQ-051 | System shall allow an admin to list all users with balance, rental limit, and ban status. | ADMIN |
| REQ-052 | System shall allow an admin to adjust a user's balance (positive or negative), ban/unban a user, and change a user's rental limit — each logged to an audit trail. | ADMIN |
| REQ-053 | System shall allow an admin to list provider accounts and manually toggle a provider's active status. | ADMIN |
| REQ-054 | System shall allow an admin to view all users' transactions for reconciliation. | ADMIN |
| REQ-055 | Every admin action that changes state (service create/update, user adjust, provider toggle) shall be recorded in an audit log with the acting admin's identity. | (system) |

### Legacy / Automation API

| ID | Requirement | Access |
|---|---|---|
| REQ-060 | System shall expose an sms-activate-compatible endpoint authenticated by API key (not session), supporting: getBalance, getNumber, getStatus, setStatus (cancel/finish), getPrices. | API-USER |
| REQ-061 | The legacy API shall use the same underlying rental/service business logic as the session-based REST API — no duplicated rules. | (system) |

### Public Website

| ID | Requirement | Access |
|---|---|---|
| REQ-070 | System shall serve a public landing page, pricing page (live data), login/signup, contact, privacy policy, and terms pages with no authentication. | GUEST |
| REQ-071 | System shall redirect an unauthenticated visitor away from any client-dashboard or admin-dashboard route to `/login`, preserving the intended destination for post-login redirect. | GUEST |
| REQ-072 | System shall redirect a non-admin user away from any admin-dashboard route back to `/dashboard`. | USER |

## 2.2 Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-001 | Performance | Rental status shall be polled server-side at ~3-second intervals per active rental (verified in `RentalPollingProcessor`). |
| NFR-002 | Reliability | Backend supplier access shall go through a single abstraction interface (`ProviderAdapter`) so no rental/wallet logic depends on a specific provider's API shape — see ADR-003. |
| NFR-003 | Security | All authenticated endpoints shall enforce authorization server-side (not only in the frontend UI) — see `14-security.md`. |
| NFR-004 | Security | All monetary fields shall be stored as integer cents to avoid floating-point rounding errors. |
| NFR-005 | Availability | The application stack shall run as a fully self-contained Docker Compose environment requiring no locally installed database/broker/cache. |
| NFR-006 | Data Integrity | Every balance-changing operation shall be wrapped in an atomic database transaction (see `WalletService.transfer`, `handleDepositWebhook`, `RentalPollingProcessor`). |
| NFR-007 | Maintainability | Business logic shall live in the service layer, not in controllers, so the same logic is reused across the REST API and the legacy API (verified: `LegacyApiController` calls `RentalsService`/`ServicesService` directly). |
| NFR-008 (TBD) | Performance | Target API response time (p95). **Clarification Required**: no formal SLO has been approved yet. |
| NFR-009 (TBD) | Scalability | Target concurrent user / rental volume. **Clarification Required**: not yet specified; current defaults (20 concurrent rentals/user, 120 req/min/IP) are engineering defaults, not business-approved capacity targets. |

## 2.3 Requirement-to-Role Traceability (summary)

See `32-traceability-matrix.md` for the full cross-document matrix. This section only maps requirement groups to roles for quick reference:

| Requirement Group | GUEST | USER | ADMIN | API-USER |
|---|---|---|---|---|
| Auth & Account | create session | manage own | manage own | n/a (key-based) |
| Rentals | — | full | view via admin panel | full (via API key) |
| Wallet | — | full | view all (reconciliation) | — |
| Services Catalog | read-only | read-only | full CRUD | read-only |
| Admin Operations | — | — | full | — |
| Public Website | full | full | full | — |
