# 28 — Admin Dashboard Documentation

All routes below live under the `(admin)` route group and are gated by both the frontend UX check and the backend `AdminOnly()` guard (`10-authentication-authorization.md` §10.4). Each page follows the same implementation pattern: a Next.js Server Component fetches initial data via `backendFetch` (forwarding the admin's session cookie as a Bearer token), then hands it to a Client Component for interactive table/form behavior.

## 28.1 `/admin` — Overview

- **Data source**: API-053 `GET /admin/overview`
- **Displays**: total user count, active rental count, today's revenue (cents), and the primary provider's live balance + health status (or a "no active provider" state if none is configured).
- **Purpose**: single-glance operational snapshot — the first screen an admin sees.

## 28.2 `/admin/users` — User Management

- **Data source**: API-056 `GET /admin/users` (up to 200, most recent signup first) — component: `AdminUsersClient`.
- **Actions available**: balance adjustment (signed cents delta), ban/unban toggle, rental-limit change — all via API-052 `PATCH /admin/users/:id` (BR-050).
- **Every action writes an audit log row** (`AdminAuditLog`, §14.15) — this is enforced server-side, not something the admin UI can bypass.
- **Gap**: no pagination — see C-09 (`09-api-documentation.md`) — the 200-row cap means very large user bases would not be fully visible on this screen without a backend pagination change.

## 28.3 `/admin/services` — Service Catalog Management

- **Data source**: API-055 `GET /admin/services` (all services, active and inactive, with provider mappings).
- **Actions available**: create a new service (API-050 — auto-maps to the currently active provider, BR-051), edit price/active-status/multi-SMS flag on an existing service (API-051).
- **Business rule surfaced in UI**: creating a service requires an active provider account to exist first (API-050 returns `404` otherwise) — the create form should be expected to fail with this specific error if no provider is active yet.

## 28.4 `/admin/providers` — Provider Account Management

- **Data source**: API-057 `GET /admin/providers`, ordered by `priority`.
- **Actions available**: toggle `isActive` (API-058) — this is the operational switch that determines which `ProviderAdapter` `ProviderRouterService` routes new rentals to (BR-030, `23-third-party-integration.md` §23.5).
- **No UI exists to create a new provider account or edit its credentials/priority** — those fields are currently seed-data/database-only. **Clarification Required (C-21)**: confirm whether provider account creation/priority-editing needs an admin UI, or remains a direct-database operation.

## 28.5 `/admin/payments` — Transaction Ledger

- **Data source**: API-054 `GET /admin/payments` (up to 200 transactions across all users, most recent first, each including the owning user's email).
- **Read-only screen** — no admin action originates from this page; it exists for financial visibility/audit, not editing (the ledger is append-only by design, BR-040).

## 28.6 Deferred / Stub Admin Screens

The following exist as navigation entries and placeholder pages only — see `11-ui-ux-screens.md` §11.1 for the general note on why stubs render an explicit deferred-status message rather than being hidden entirely:

| Screen | Why it's a stub |
|---|---|
| `/admin/cms` | No backend content-management entity exists; scoped to a single announcement-banner field for Phase 2. |
| `/admin/fraud` | No fraud/anomaly-detection logic exists in the backend (§14.13). |
| `/admin/referrals` | Referral system is not enforced yet (`03-business-logic.md` §3.9, C-05/C-06 role gaps). |
| `/admin/settings` | No backend settings entity exists; current configuration is entirely environment-variable-driven (`19-environment-configuration.md`). |

## 28.7 Roles Permitted

Only `ROLE-003` (ADMIN) per `04-user-roles-permissions.md`. There is no Super Admin or Staff/support-tier role (C-05, C-06) — every admin has identical, full access to every screen in this document; there is no per-admin permission scoping.
