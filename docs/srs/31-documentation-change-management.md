# 31 — Documentation Change Management

## 31.1 Purpose

This document defines how the 31-document Software Documentation Package (`docs/srs/`) is kept accurate as the odoSMS system evolves — without it, documentation drifts from the real implementation and stops being trustworthy (the exact failure mode the package's own ground rules were written to prevent, per `00-INDEX.md`).

## 31.2 Source of Truth Hierarchy

1. **Approved business logic and requirements** (as originally specified) are the final source of truth for *what the system should do* — no document in this package may silently redefine them (`00-INDEX.md` ground rules).
2. **The actual codebase** is the source of truth for *what the system currently does* — every technical document in this package (07, 09, 10, 12, 13, etc.) was written by reading the real source files (controllers, DTOs, services, `schema.prisma`, `docker-compose.yml`) rather than from memory or assumption, and must continue to be updated this way.
3. Where the two diverge — an approved requirement not yet implemented, or an implementation detail with no corresponding approved requirement — the document says so explicitly (a "Clarification Required," a "TBD," or an explicit "Not Implemented" status) rather than picking one silently.

## 31.3 When a Document Must Be Updated

A change to any of the following requires updating the corresponding document(s) in the same commit or pull request, not as a follow-up "someday":

| Change type | Document(s) to update |
|---|---|
| New/changed API endpoint or DTO field | `09-api-documentation.md`, possibly `02-requirement-specification-srs.md` |
| New/changed database table or column | `07-database-design.md`, `08-erd.md` |
| New/changed business rule | `03-business-logic.md` — **never edit the rule's meaning without confirming it against the approved source; add a new BR-XXX rather than silently repurposing an existing one** |
| New/changed user role or permission | `04-user-roles-permissions.md` |
| New/changed screen or route | `11-ui-ux-screens.md`, and `28-admin-dashboard.md`/`29-client-dashboard.md` as applicable |
| Security-relevant change (auth, secrets, CORS, rate limiting) | `14-security.md`, `10-authentication-authorization.md` |
| New environment variable | `19-environment-configuration.md` |
| New third-party integration | `23-third-party-integration.md` |
| Resolving a Clarification (C-XX) | The document(s) containing that C-XX marker — replace the marker with the resolved decision, or explicitly note it remains open with the reason |

## 31.4 Traceability ID Stability

`REQ-XXX`, `BR-XXX`, `API-XXX`, `TC-XXX`, `DB-XXX`, `ROLE-XXX`, `RES-XXX`, `NFR-XXX`, and `C-XX` identifiers, once assigned, are **never renumbered or reused for a different meaning** — a removed requirement/rule is marked "Deprecated" or "Removed," not deleted and its number recycled, so historical references (commit messages, `32-traceability-matrix.md`, prior discussions) don't silently point at something else later.

## 31.5 Adding a New Clarification

When a new ambiguity or conflict is discovered (during implementation, QA, or a later documentation pass), it is assigned the next sequential `C-XX` id (the package is currently at C-26 as of this document, `14-security.md` through `30-production-readiness-checklist.md`) and added to the relevant document's own clarifications list — it is never resolved by guessing at the business intent.

## 31.6 Versioning & Change Log

**Not currently implemented as a separate mechanism** — git commit history on `docs/srs/**` (Conventional Commits, `27-development-workflow.md` §27.3) is the change log of record for this package today; each commit in this package's history is scoped to one priority category (e.g. "package part 3 — authentication/authorization, security..."). **Recommendation**: if the package grows a wider audience (external stakeholders who don't read git history), add a per-document "Last Updated / Last Reviewed" line — not implemented now since it would need to be maintained by hand and risks going stale itself if not enforced.

## 31.7 Review Cadence

**Clarification Required (C-27)**: no formal review cadence (e.g. "re-verify every document against the codebase quarterly") has been agreed. Until one is set, the practical trigger for review is any of the change types in §31.3 — this is reactive, not scheduled, and may miss silent drift if a code change is made without a corresponding doc update being remembered.

## 31.8 Ownership

**Clarification Required (C-27, cont.)**: no single owner has been designated for keeping `docs/srs/` accurate as the team grows past its current size — currently whoever makes a code change is implicitly responsible for the corresponding doc update (§31.3), which is workable for a small team but does not scale without an explicit owner or a CI check enforcing it.

## 31.9 Recommendation (do not alter current implementation)

- **Recommendation**: once CI/CD exists (`18-cicd.md`), consider a lightweight check that flags a PR touching `apps/backend/src/**/*.controller.ts` or `prisma/schema.prisma` without a corresponding change under `docs/srs/` — not a hard block (that would be too blunt for the many changes that don't need a doc update), but a visible reminder.
