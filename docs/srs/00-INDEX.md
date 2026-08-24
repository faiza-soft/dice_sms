# odoSMS — Software Documentation Package (Index)

This package contains 31 standalone documents plus a final Traceability Matrix, covering the full software lifecycle for odoSMS (SMS/OTP virtual number rental marketplace). Each file is independently exportable.

**Source-of-truth rule**: All business logic, requirements, and workflows documented here reflect the **already-approved and implemented** system (verified end-to-end against the running application — see `docs/MASTER_PLAN.md` §Summary for the QA verification record). Nothing in this package changes existing business logic. Where a requirement is ambiguous, undecided, or not yet implemented, it is marked **TBD / Clarification Required** rather than assumed. Where an alternative approach might be worth considering, it is marked **Recommendation** and does not alter the documented behavior.

**ID scheme**: `REQ-XXX` (requirement), `BR-XXX` (business rule), `API-XXX` (API endpoint), `DB-XXX` (database table), `TC-XXX` (test case), `SCR-XXX` (UI screen), `ROLE-XXX` (role/permission).

**Priority order followed**: Business Requirement → Business Logic → System Design → Database Design → API Design → UI/UX → Development → Testing → Deployment → Maintenance.

**Package status**: All 31 documents plus the Traceability Matrix are complete. `32-traceability-matrix.md` §32.10 is the single consolidated list of every open Clarification (C-01 through C-28) raised across the package.

| # | Document | File |
|---|---|---|
| 1 | Project Overview & Scope | `01-project-overview-scope.md` |
| 2 | Requirement Specification (SRS) | `02-requirement-specification-srs.md` |
| 3 | Business Logic Documentation | `03-business-logic.md` |
| 4 | User Roles & Permission Documentation | `04-user-roles-permissions.md` |
| 5 | System Workflow Documentation | `05-system-workflow.md` |
| 6 | System Architecture / System Design | `06-system-architecture.md` |
| 7 | Database Design | `07-database-design.md` |
| 8 | ERD Documentation | `08-erd.md` |
| 9 | API Documentation | `09-api-documentation.md` |
| 10 | Authentication & Authorization Documentation | `10-authentication-authorization.md` |
| 11 | UI/UX & Screen Documentation | `11-ui-ux-screens.md` |
| 12 | Frontend Technical Documentation | `12-frontend-technical.md` |
| 13 | Backend Technical Documentation | `13-backend-technical.md` |
| 14 | Security Documentation | `14-security.md` |
| 15 | Testing Documentation | `15-testing.md` |
| 16 | QA & Bug Management Documentation | `16-qa-bug-management.md` |
| 17 | Deployment Documentation | `17-deployment.md` |
| 18 | CI/CD Documentation | `18-cicd.md` |
| 19 | Environment Configuration Documentation | `19-environment-configuration.md` |
| 20 | Logging & Monitoring Documentation | `20-logging-monitoring.md` |
| 21 | Backup & Recovery Documentation | `21-backup-recovery.md` |
| 22 | Performance & Scalability Documentation | `22-performance-scalability.md` |
| 23 | Third-Party Integration Documentation | `23-third-party-integration.md` |
| 24 | Notification System Documentation | `24-notification-system.md` |
| 25 | Error Handling Documentation | `25-error-handling.md` |
| 26 | Coding Standards & Development Guidelines | `26-coding-standards.md` |
| 27 | Project Development Workflow | `27-development-workflow.md` |
| 28 | Admin Dashboard Documentation | `28-admin-dashboard.md` |
| 29 | Client/User Dashboard Documentation | `29-client-dashboard.md` |
| 30 | Production Readiness Checklist | `30-production-readiness-checklist.md` |
| 31 | Documentation Change Management | `31-documentation-change-management.md` |
| — | Documentation Traceability Matrix | `32-traceability-matrix.md` |

Related packages already in this repo (not duplicated here, cross-referenced where relevant): `docs/MASTER_PLAN.md` (single-file business-logic + lifecycle summary), `docs/GIT_WORKFLOW.md`, `docs/ARCHITECTURE_DECISIONS.md`, `docs/WEBSITE_PLAN.md`, `docs/DASHBOARD_PLAN.md`.
