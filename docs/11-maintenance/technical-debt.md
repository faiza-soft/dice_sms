# Technical Debt

Classified by severity, based on direct code inspection — not a general "everything could be better" list.

## Critical

| Item | Detail |
|---|---|
| **P2P transfer is unreachable in production** | `transfersEnabled` defaults to `false`, and no code path anywhere (no self-service UI, no admin control) ever sets it to `true`. The feature is fully built and tested but functionally dead. See [`known-limitations.md`](known-limitations.md). |
| **No backup/disaster-recovery pipeline** | This platform holds real financial balances; there is currently no automated backup of any kind. See [`../08-devops/backup-recovery.md`](../08-devops/backup-recovery.md). |
| **No CI pipeline** | Nothing runs the existing 36-test suite automatically on a pull request — a regression can merge undetected. |

## High

| Item | Detail |
|---|---|
| **Test coverage is narrow** | Only `RentalsService`, `WalletService`, `TellabotAdapter`, and one decorator are tested. `AuthService` — password/JWT/2FA/role-bootstrap logic — has zero automated coverage despite being equally security-critical. |
| **No dedicated rate limit on auth endpoints** | `/auth/login`, `/auth/signup`, `/wallet/transfer` share only the generic 120 req/min/IP limit — not tight enough to meaningfully slow a targeted attack on one account. |
| **Documentation had drifted from the codebase** | Prior to this document set, several internal docs (`docs/srs/*`, `docs/MASTER_PLAN.md`) described referrals, 2FA, blog CMS, and the test suite as "not implemented" when they in fact were — see [`../12-reference/faq.md`](../12-reference/faq.md). This document set was written directly from the code specifically to correct that drift; keep it that way by updating docs in the same PR as the code change going forward. |

## Medium

| Item | Detail |
|---|---|
| **No dedicated admin-index on `Rental.status` alone** | The admin overview's "all active rentals" count is a full-table scan — `(userId, status)` doesn't serve a status-only query (Postgres needs `userId` as the leftmost prefix), and the indexes added since (`serviceId`, `createdAt`, `(isLtr, status, expiresAt)`) don't cover this either. Not yet a measured problem, worth revisiting at scale. |
| **No frontend tests at all** | Zero test files — every regression there is caught only by manual QA. |
| **`PushDevice` in `schema.prisma` is orphaned** | Was only ever meant to be populated by `apps/mobile-bff`, which was removed as unused (no mobile client existed). Nothing reads or writes the table now — pending a decision to drop it in a migration. |
| **`FIVESIM_API_KEY`/`GRIZZLYSMS_API_KEY` in `.env.example` with no adapter code** | Placeholders for providers that were planned but never implemented — confusing for a new developer setting up `.env` for the first time. |

## Low

| Item | Detail |
|---|---|
| **No frontend image-optimization strategy confirmed** | Blog cover images use plain `<img>`, not `next/image`, in at least the pages checked during this documentation pass. |
| **No API versioning** | The Core REST API has no `/v1/` prefix or version header — acceptable pre-1.0, worth deciding before a public integration surface stabilizes. |

## Not Technical Debt (Intentional, Documented Design Decisions)

For completeness — these are sometimes *mistaken* for debt but are deliberate: the `push-devices` empty module folder (no mobile client exists yet to register one — see [Known Limitations](known-limitations.md)), and the `ADMIN_EMAILS` break-glass admin fallback existing alongside a database `role` column (an intentional safety net, not duplication to clean up). (The LTR schema fields and the `webhooks` module folder were both filled in — see [Known Limitations](known-limitations.md) and [`../05-api/webhooks.md`](../05-api/webhooks.md).)
