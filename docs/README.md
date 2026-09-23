# DiceSMS — Documentation Index

Complete, code-verified documentation for DiceSMS — a virtual phone-number rental marketplace. Every claim in this document set was checked directly against the running codebase (routes, DTOs, guards, schema, env vars, tests, Dockerfiles) as of **Sep 22, 2026**, on branch `infra/mahbub`. Where something couldn't be confirmed, it's marked **Not implemented**, **Not found in repository**, or **Requires confirmation** rather than assumed.

> **Relationship to the older `docs/` files** (`MASTER_PLAN.md`, `srs/`, `COMPLETE_SOFTWARE_DOCUMENTATION.md`, etc.): those were written earlier in the project and have drifted from the current codebase in several places (see [`12-reference/faq.md`](12-reference/faq.md)). This numbered document set supersedes them as the source of truth going forward; the older files are left in place for historical reference, not deleted.

## 01 — Overview

- [Project Overview](01-overview/project-overview.md) — what DiceSMS is, in one page
- [Business Requirements](01-overview/business-requirements.md)
- [Product Requirements](01-overview/product-requirements.md)
- [System Scope](01-overview/scope.md) — in scope / out of scope / future

## 02 — Business

- [Feature Documentation](02-business/features.md) — every major feature, in depth
- [User Roles](02-business/user-roles.md)
- [Permission Matrix](02-business/permissions.md)
- [User Journeys](02-business/user-journeys.md)

## 03 — Architecture

- [System Architecture](03-architecture/system-architecture.md)
- [Frontend Architecture](03-architecture/frontend-architecture.md)
- [Backend Architecture](03-architecture/backend-architecture.md)
- [Technology Stack](03-architecture/technology-stack.md)

## 04 — Database

- [Database Overview](04-database/database-overview.md)
- [Schema](04-database/schema.md) — every table, column by column
- [Relationships (ERD)](04-database/relationships.md)
- [Normalization](04-database/normalization.md)
- [Indexes](04-database/indexes.md)
- [Migrations](04-database/migrations.md)

## 05 — API

- [API Overview](05-api/api-overview.md)
- [Authentication](05-api/authentication.md)
- [Endpoints](05-api/endpoints.md) — every route
- [Error Handling](05-api/errors.md)
- [Webhooks](05-api/webhooks.md)

## 06 — Frontend

- [Page Inventory](06-frontend/pages.md) — every route, what's on it
- [Components](06-frontend/components.md)
- [State Management](06-frontend/state-management.md)
- [Data Flow](06-frontend/data-flow.md)

## 07 — Security

- [Security](07-security/security.md)
- [Data Privacy](07-security/privacy.md)

## 08 — DevOps

- [Environment Variables](08-devops/environment.md)
- [Local Development Setup](08-devops/development.md)
- [Docker](08-devops/docker.md)
- [Deployment](08-devops/deployment.md)
- [CI/CD](08-devops/ci-cd.md)
- [Backup &amp; Disaster Recovery](08-devops/backup-recovery.md)

## 09 — Testing

- [Testing](09-testing/testing.md) — what's actually covered (36 tests, 4 files)
- [QA Test Plan](09-testing/qa-test-plan.md)

## 10 — Guides

- [Administrator Guide](10-guides/admin-guide.md)
- [User Guide](10-guides/user-guide.md)
- [Developer / API Integration Guide](10-guides/developer-guide.md)

## 11 — Maintenance

- [Troubleshooting](11-maintenance/troubleshooting.md)
- [Maintenance Guide](11-maintenance/maintenance.md)
- [Technical Debt](11-maintenance/technical-debt.md)
- [Known Limitations](11-maintenance/known-limitations.md) — read this one first if evaluating production-readiness

## 12 — Reference

- [Glossary](12-reference/glossary.md)
- [FAQ](12-reference/faq.md)
- [Changelog](12-reference/changelog.md)
- [Roadmap](12-reference/roadmap.md)
- Architecture Decision Records: see `docs/ARCHITECTURE_DECISIONS.md` at the repository root (not duplicated here)

---

## If You Only Read Three Documents

1. [Project Overview](01-overview/project-overview.md) — what this is
2. [Feature Documentation](02-business/features.md) — how it actually works
3. [Known Limitations](11-maintenance/known-limitations.md) — what's real vs. not yet, before you rely on anything
