# Technical Debt

Classified by severity, based on direct code inspection — not a general "everything could be better" list.

## Critical

| Item | Detail |
|---|---|
| **P2P transfer is unreachable in production** | `transfersEnabled` defaults to `false`, and no code path anywhere (no self-service UI, no admin control) ever sets it to `true`. The feature is fully built and tested but functionally dead. See [`known-limitations.md`](known-limitations.md). |
| **No backup/disaster-recovery pipeline** | This platform holds real financial balances; there is currently no automated backup of any kind. See [`../08-devops/backup-recovery.md`](../08-devops/backup-recovery.md). |
| **No CI pipeline** | Nothing runs the existing 36-test suite automatically on a pull request — a regression can merge undetected. |
| **Rental creation can orphan a charge on job-enqueue failure** | `rentals/rentals.service.ts` `create()`: if enqueueing the polling job fails after the rental row (and, for long-term rentals, the balance charge) has already committed, the rental is left orphaned — never polled — and the charge is never refunded. Found in a 2026-09-22 line-by-line code review. |
| **Admin audit-log writes aren't transactional or error-handled** | Every admin service's `AdminAuditService.log()` call is awaited outside the mutation's own transaction with no try/catch. If the audit-log insert fails after a mutation (e.g. a refund, a balance adjustment) already committed, the admin sees an error and may retry an action that already succeeded. Found in a 2026-09-22 line-by-line code review. |

## High

| Item | Detail |
|---|---|
| **Test coverage is narrow** | Only `RentalsService`, `WalletService`, `TellabotAdapter`, and one decorator are tested. `AuthService` — password/JWT/2FA/role-bootstrap logic — has zero automated coverage despite being equally security-critical. |
| **Documentation had drifted from the codebase** | Prior to this document set, several internal docs (`docs/srs/*`, `docs/MASTER_PLAN.md`) described referrals, 2FA, blog CMS, and the test suite as "not implemented" when they in fact were — see [`../12-reference/faq.md`](../12-reference/faq.md). This document set was written directly from the code specifically to correct that drift; keep it that way by updating docs in the same PR as the code change going forward. This entry itself is an example: this list previously claimed no dedicated rate limit existed on auth endpoints, when `auth.controller.ts`/`wallet.controller.ts` already had `@Throttle()` on signup (5/min), login (10/min), and transfer (10/min) tighter than the app-wide default — verified by reading the code, not carried forward. |
| **Long-term-rental polling has no idempotency check** | `rentals/processors/rental-polling.processor.ts`'s "received code" branch for long-term rentals has no idempotency check, so a provider that keeps echoing an already-delivered code can write duplicate code records on every poll cycle. Found in a 2026-09-22 line-by-line code review. |

## Medium

| Item | Detail |
|---|---|
| **No frontend tests at all** | Zero test files — every regression there is caught only by manual QA. |
| **`FIVESIM_API_KEY`/`GRIZZLYSMS_API_KEY` in `.env.example` with no adapter code** | Placeholders for providers that were planned but never implemented — confusing for a new developer setting up `.env` for the first time. |
| **`RolesGuard` fails open without a `@Roles(...)` decorator** | The backend `RolesGuard` allows any authenticated user through if a controller is ever written without a `@Roles(...)` decorator. Not currently exploited — every existing admin route uses the safe composed decorators — but a latent gap for future controllers. Found in a 2026-09-22 line-by-line code review. |
| **`/esim` route missing from the session-check allow-list** | The frontend proxy middleware's session-check allow-list omits `/esim`, and the client-side `RoleGuard` component falls back to allowing an unauthenticated visitor through for that route specifically — every other client route is covered. Currently low-impact since the page only renders placeholder data. Found in a 2026-09-22 line-by-line code review. |

## Low

| Item | Detail |
|---|---|
| **No frontend image-optimization strategy confirmed** | Blog cover images use plain `<img>`, not `next/image`, in at least the pages checked during this documentation pass. |
| **No API versioning** | The Core REST API has no `/v1/` prefix or version header — acceptable pre-1.0, worth deciding before a public integration surface stabilizes. |
| **Legacy public automation API doesn't validate `max_price` as numeric** | A malformed `max_price` query parameter silently disables the price cap instead of erroring. Found in a 2026-09-22 line-by-line code review. |

## Not Technical Debt (Intentional, Documented Design Decisions)

For completeness — these are sometimes *mistaken* for debt but are deliberate: the `push-devices` empty module folder (no mobile client exists yet to register one — see [Known Limitations](known-limitations.md)), and the `ADMIN_EMAILS` break-glass admin fallback existing alongside a database `role` column (an intentional safety net, not duplication to clean up). (The LTR schema fields and the `webhooks` module folder were both filled in — see [Known Limitations](known-limitations.md) and [`../05-api/webhooks.md`](../05-api/webhooks.md).)
