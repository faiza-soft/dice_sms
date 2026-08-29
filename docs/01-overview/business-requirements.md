# Business Requirements Document

## Business Objectives

1. Generate revenue from the margin between wholesale number cost and retail rental price.
2. Build user trust through a zero-risk billing model ("no code, no charge"), to drive repeat usage in a market where competitors have a reputation for unreliable refunds.
3. Support both individual users (dashboard) and automated/bulk users (API) from one platform.
4. Keep the platform operable by non-engineers via a full admin console.

## Business Problems Addressed

- Users don't want to expose a real phone number to third-party signups.
- Existing rental services in this market are unreliable (dead numbers, no refund) or have shut down outright, leaving user balances stranded.
- Developers automating account creation need a stable, scriptable API, not just a web UI.

## Business Requirements

| ID | Requirement | Why it exists | Who uses it | When | Business rule |
|---|---|---|---|---|---|
| BR-01 | No charge until a code is received | Removes the user's financial risk on a "dead number" | All users | Every rental | See [Business Logic](../02-business/features.md#rental) — balance debited only on `RECEIVED` |
| BR-02 | Per-service retail pricing, admin-controlled | Lets the business set margin independent of wholesale cost | Admin | Service creation/edit | Retail price never derived automatically from wholesale cost |
| BR-03 | Wallet is crypto-funded | Avoids card-processor fees and chargeback risk | All users | Deposit flow | Only USDT (TRC-20) and Bitcoin via NOWPayments today |
| BR-04 | Referral commission | Incentivizes user-driven growth | Referrer | On a referred user's charged rental | 5% commission, $1,000 lifetime cap per referral, 40-day attribution window |
| BR-05 | Two-tier admin access | Lets support staff triage without risking mutation | Staff, Admin | Admin console access | `staff` = read-only; `admin` = full control |
| BR-06 | Automation-compatible API | Lets existing scripts (written for the sms-activate/DaisySMS convention) work against this platform unmodified | Developers/resellers | API integration | See [`05-api/endpoints.md`](../05-api/endpoints.md#legacy-api) |

## Functional Requirements

See [`product-requirements.md`](product-requirements.md) for the full feature list broken out by priority, and [`scope.md`](scope.md) for in/out-of-scope status.

## Non-Functional Requirements

| Category | Requirement |
|---|---|
| Performance | Background rental-status polling every 3 seconds, server-side (never blocks the user's browser) |
| Concurrency | 20 simultaneous active rentals per account by default, admin-adjustable |
| Security | Argon2 password hashing, JWT (httpOnly cookie) sessions, server-side role re-verification on every request, CORS allowlist enforced at boot, webhook HMAC signature verification |
| Auditability | Every sensitive admin action (ban, balance adjustment, role grant) is written to `AdminAuditLog` |
| Data integrity | All monetary values stored as integer cents; the transaction ledger is append-only |

## Business Rules

The full, detailed rule set (rental lifecycle, pricing, wallet/ledger, roles, referral, provider selection, failure handling) is documented in [`02-business/features.md`](../02-business/features.md) to avoid duplicating it here — this document defines *why* those rules exist; that one defines exactly *what* they do.

## Business Constraints

- Deposits are crypto-only; no card/PayPal processor is integrated (Not implemented).
- Numbers are sourced from one live provider at a time in the current deployment; the multi-provider abstraction exists in code but automatic failover between multiple *simultaneously active* providers has not been exercised in production (Requires confirmation before relying on it operationally).
- No native mobile app exists yet — only its backend-for-frontend.

## Assumptions

- The business accepts crypto-only funding as sufficient for the current stage (explicit product decision, not a technical limitation of the payment gateway interface, which is provider-agnostic).
- `ADMIN_EMAILS` (an environment variable) is an acceptable admin-bootstrap mechanism at this scale; a full admin-management UI exists in the admin console (`/admin/settings`) as the primary path, with the env var as a break-glass fallback.

## Dependencies

- A wholesale SMS provider account with a real API key (`sms-man` is the primary coded adapter — see [`03-architecture/backend-architecture.md`](../03-architecture/backend-architecture.md#provider-abstraction)).
- A NOWPayments account (crypto payment gateway) for real deposits.
- A Gmail account (app password) for outbound transactional email, or the platform silently falls back to logging emails instead of sending them (Not production-viable — see [`11-maintenance/known-limitations.md`](../11-maintenance/known-limitations.md)).

## Success Criteria

Not formally defined in the repository (**Not found in repository**) — no KPI targets, growth targets, or revenue targets are recorded in code or docs. Recommend the business define these explicitly (e.g. target margin %, rental success rate, monthly active renters) — see [`12-reference/roadmap.md`](../12-reference/roadmap.md).

## KPIs

**Not found in repository.** No analytics/metrics collection exists yet beyond what an admin can see live in the admin console (user count, active rentals, revenue — via `/admin/overview`).
