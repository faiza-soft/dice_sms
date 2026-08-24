# 32 — Documentation Traceability Matrix

This is the closing document of the Software Documentation Package (`00-INDEX.md` through `31-documentation-change-management.md`). It shows, for every functional area, the chain **Requirement → Business Logic → API → Database → UI → Test Case**, and separately consolidates every open Clarification (`C-XX`) raised across the 31 preceding documents.

Legend: `—` = no entry exists at this link in the chain (a genuine gap, not an omission from this table). `N/A` = not applicable for this row (e.g. a system-only requirement has no UI screen).

## 32.1 Authentication & Account

| REQ | Business Rule | API | Database | UI | Test Case |
|---|---|---|---|---|---|
| REQ-001 (signup) | BR-062 (key hashing, related) | API-001 | DB-001 (`users`) | `/signup` | — |
| REQ-002 (login) | BR-060, BR-061 | API-002 | DB-001 | `/login` | — |
| REQ-003 (get profile) | — | API-003 | DB-001 | `/profile` | — |
| REQ-004 (refresh) | — | API-004 | DB-001 | N/A (background) | — |
| REQ-005 (API key regen) | BR-062 | API-005 | DB-001 | `/profile` | — |
| REQ-006 (reject banned login) | BR-061 | API-002 | DB-001 | `/login` | — |
| REQ-007 (TBD — email verification) | — (C-10) | — | — | `/signup` (no-op) | — |
| REQ-008 (TBD — password reset) | — (C-10) | — | — | `/forgot-password`, `/reset-password` (stub) | — |

## 32.2 Rentals (Core Feature)

| REQ | Business Rule | API | Database | UI | Test Case |
|---|---|---|---|---|---|
| REQ-010 (rent a number) | BR-020, BR-021, BR-031 | API-010 | DB-005 (`rentals`), DB-004 (`provider_service_map`) | `/dashboard` | TC-018 |
| REQ-011 (area/carrier filters) | BR-020 (step 5, provider passthrough) | API-010 | DB-005 | `/dashboard` | — |
| REQ-012 (max price) | BR-020 (step 2) | API-010 | DB-005 | `/dashboard` | TC-014 |
| REQ-013 (reject unknown/inactive service) | BR-020 (step 1) | API-010 | DB-002 (`services`) | `/dashboard` | TC-012, TC-013 |
| REQ-014 (reject insufficient balance) | BR-020 (step 3) | API-010 | DB-001, DB-005 | `/dashboard` | TC-015 |
| REQ-015 (reject over concurrency limit) | BR-020 (step 4), BR-022 | API-010 | DB-005 | `/dashboard` | TC-016 |
| REQ-016 (list rentals) | — | API-011 | DB-005, DB-006 (`sms_codes`) | `/dashboard`, `/history` | — |
| REQ-017 (cancel rental) | BR-012 | API-012 | DB-005 | `/dashboard` | TC-019, TC-020, TC-021 |
| REQ-018 (auto status polling) | BR-013, BR-014 | N/A (background job) | DB-005, DB-006 | N/A | — |
| REQ-019 (charge only on receipt) | BR-001 | N/A (background job) | DB-005, DB-007 (`transactions`) | `/dashboard` (reflected via balance) | TC-018 |
| REQ-020 (expire with no charge) | BR-002, BR-014 | N/A (background job) | DB-005 | `/dashboard` | — |

## 32.3 Wallet

| REQ | Business Rule | API | Database | UI | Test Case |
|---|---|---|---|---|---|
| REQ-030 (balance + history) | — | API-023 | DB-001, DB-007 | `/wallet` | TC-001 |
| REQ-031 (initiate deposit) | BR-041 (a–b) | API-020 | DB-008 (`pending_deposits`) | `/wallet` | — |
| REQ-032 (credit on webhook confirm) | BR-041 (c, g) | API-021 | DB-001, DB-007, DB-008 | N/A (system callback) | TC-011 |
| REQ-033 (webhook idempotency) | BR-041 (e) | API-021 | DB-008 | N/A | TC-009 |
| REQ-034 (transfer, opt-in gated) | BR-042 (a), BR-043 | API-022 | DB-001, DB-007 | `/wallet` | TC-002, TC-006 |
| REQ-035 (reject self-transfer) | BR-042 (b) | API-022 | DB-001 | `/wallet` | TC-003 |
| REQ-036 (reject over-balance transfer) | BR-042 (c) | API-022 | DB-001 | `/wallet` | TC-004 |
| REQ-037 (reject unknown recipient) | BR-042 (d) | API-022 | DB-001 | `/wallet` | TC-005 |
| REQ-038 (TBD — invoice PDF) | — | — | — | — | — |

## 32.4 Services Catalog

| REQ | Business Rule | API | Database | UI | Test Case |
|---|---|---|---|---|---|
| REQ-040 (public list) | — | API-030 | DB-002 | `/` (dashboard service dropdown, `/pricing`) | — |
| REQ-041 (admin create service) | BR-051 | API-050 | DB-002, DB-004 | `/admin/services` | — |
| REQ-042 (admin update service) | — | API-051 | DB-002 | `/admin/services` | — |
| REQ-043 (TBD — suggest-a-service) | — | — | — | — | — |

## 32.5 Admin Operations

| REQ | Business Rule | API | Database | UI | Test Case |
|---|---|---|---|---|---|
| REQ-050 (admin overview) | — | API-053 | DB-001, DB-005, DB-003 (`provider_accounts`) | `/admin` | — |
| REQ-051 (list users) | — | API-056 | DB-001 | `/admin/users` | — |
| REQ-052 (adjust/ban/limit user) | BR-050, RES-001 | API-052 | DB-001, DB-007, DB-012 (`admin_audit_log`) | `/admin/users` | — |
| REQ-053 (list/toggle providers) | BR-030 | API-057, API-058 | DB-003 | `/admin/providers` | — |
| REQ-054 (view all transactions) | — | API-054 | DB-007 | `/admin/payments` | — |
| REQ-055 (audit log every admin action) | BR-050, BR-051 | (side effect of API-050/051/052/058) | DB-012 | (not directly surfaced in any screen — Clarification: no audit-log viewer UI exists, see note below) | — |

**Gap noted while building this matrix**: REQ-055 is fully enforced server-side (every listed action writes an `AdminAuditLog` row) but no admin screen exists to *read* the audit log — it is currently a write-only trail from the UI's perspective, queryable only via direct database access. This was not previously called out as a distinct clarification in `04`, `09`, or `28`; recorded here as **C-28** (new) — confirm whether an audit-log viewer screen is required.

## 32.6 Legacy / Automation API

| REQ | Business Rule | API | Database | UI | Test Case |
|---|---|---|---|---|---|
| REQ-060 (sms-activate-compatible endpoint) | BR-070, BR-071 | API-060 | DB-001, DB-002, DB-004, DB-005, DB-006 | `/api` (developer docs page) | — |
| REQ-061 (shared logic, no duplication) | (structural — `13-backend-technical.md` §13.3 layering) | API-060 (dispatches to `RentalsService`/`ServicesService`) | — | — | — |

## 32.7 Public Website

| REQ | Business Rule | API | Database | UI | Test Case |
|---|---|---|---|---|---|
| REQ-070 (public pages) | — | API-030 (pricing only) | DB-002 | `/`, `/pricing`, `/login`, `/signup`, `/contact`, `/privacy-policy`, `/terms` | — |
| REQ-071 (redirect unauth from client/admin) | — | N/A (frontend-only, `proxy.ts`) | — | all `(client)`/`(admin)` routes | — |
| REQ-072 (redirect non-admin from admin) | RES-001 (backend), `proxy.ts` (frontend UX) | N/A | — | all `(admin)` routes | — |

## 32.8 Non-Functional Requirements

| NFR | Verified by |
|---|---|
| NFR-001 (3s polling) | `03-business-logic.md` BR-013; `22-performance-scalability.md` §22.1 |
| NFR-002 (provider abstraction) | `06-system-architecture.md` §6.5; `23-third-party-integration.md` §23.2 |
| NFR-003 (server-side authz) | `10-authentication-authorization.md` §10.4; `14-security.md` §14.3 |
| NFR-004 (integer cents) | `07-database-design.md` Design Decisions; `26-coding-standards.md` §26.3 |
| NFR-005 (self-contained Docker) | `27-development-workflow.md` §27.4 |
| NFR-006 (atomic transactions) | `03-business-logic.md` BR-041(g), BR-043; TC-006, TC-011 |
| NFR-007 (business logic in service layer) | `13-backend-technical.md` §13.3; verified by REQ-061 |
| NFR-008 (TBD — response-time SLO) | Unresolved — `02-requirement-specification-srs.md` §2.2 |
| NFR-009 (TBD — capacity target) | Unresolved — `22-performance-scalability.md` §22.8 (C-14) |

## 32.9 Role → Access Cross-Reference

See `04-user-roles-permissions.md` for the full Permission Matrix (ROLE-001 through ROLE-004, RES-001 through RES-006). Every REQ row in §32.1–32.7 carries its "Access" column from `02-requirement-specification-srs.md` §2.1, which maps 1:1 onto these role IDs.

## 32.10 Consolidated Clarification Index (C-01 through C-28)

| ID | Topic | Raised in |
|---|---|---|
| C-01 | `FINISHED` rental status never set by any code path | `03-business-logic.md` |
| C-02 | No automatic multi-provider failover | `03-business-logic.md` |
| C-03 | `RENTAL_REFUND` / `REFERRAL_COMMISSION` transaction types unused | `03-business-logic.md` |
| C-04 | Ban check only at login, not per-request for JWT sessions | `03-business-logic.md` |
| C-05 | No admin-management UI (adding/removing admins) | `04-user-roles-permissions.md` |
| C-06 | No Super Admin / Staff intermediate role | `04-user-roles-permissions.md` |
| C-07 | Logout does not invalidate the JWT server-side | `05-system-workflow.md` |
| C-08 | No scheduled/exportable reporting workflow | `05-system-workflow.md` |
| C-09 | No pagination on any list endpoint | `09-api-documentation.md` |
| C-10 | Email verification / password reset not implemented | `10-authentication-authorization.md` |
| C-11 | Sliding-session model vs. true refresh-token pair | `10-authentication-authorization.md` |
| C-12 | `sameSite: lax` alone vs. explicit CSRF token | `14-security.md` |
| C-13 | Whether `GET /services` should be cached | `22-performance-scalability.md` |
| C-14 | No approved concurrent-user/throughput target | `22-performance-scalability.md` |
| C-15 | No retry/backoff policy for SMS-Man transient failures | `23-third-party-integration.md` |
| C-16 | No reconciliation process for a missed deposit webhook | `23-third-party-integration.md` |
| C-17 | No approved notification event/channel specification | `24-notification-system.md` |
| C-18 | `/health` does not check dependency connectivity | `20-logging-monitoring.md` |
| C-19 | No formal design-file deliverable (Figma etc.) | `11-ui-ux-screens.md` |
| C-20 | No accessibility standard/audit performed | `11-ui-ux-screens.md` |
| C-21 | No admin UI for provider account creation/priority editing | `28-admin-dashboard.md` |
| C-22 | No standardized frontend error-display convention | `25-error-handling.md` |
| C-23 | Whether relaxed backend lint rules should tighten to `error` | `26-coding-standards.md` |
| C-24 | No formal bug-tracking tool or adopted severity standard | `16-qa-bug-management.md` |
| C-25 | No hosting provider/platform chosen yet | `17-deployment.md` |
| C-26 | Whether zero-downtime deploys are a launch requirement | `17-deployment.md` |
| C-27 | No agreed documentation review cadence or owner | `31-documentation-change-management.md` |
| C-28 | No admin-log viewer UI (audit trail is write-only from the UI) | This document, §32.5 |

## 32.11 How to Use This Matrix

- To find everything relevant to a single requirement: locate its `REQ-XXX` row in §32.1–32.7 and follow each populated cell to the named document.
- To find what a piece of code actually implements: search the relevant document (`03` for rules, `09` for endpoints, `07`/`08` for schema) for the file/method names cited there — every rule and endpoint in this package traces back to a specific source file, not an assumption.
- To find what is still undecided: §32.10 is the single list of every open business/technical decision raised across all 31 documents — nothing in this package resolves a `C-XX` on its own; each requires an explicit decision from the business (`00-INDEX.md` ground rules, `31-documentation-change-management.md` §31.5).
