# 15 — Testing Documentation

Source of truth for strategy/priority is `docs/TESTING_STRATEGY.md`; this document restates it in the numbered package format and adds the concrete TC-XXX inventory for tests that now exist.

## 15.1 Test Types & Tooling

| Type | Tool | Status |
|---|---|---|
| Unit tests | Jest, `ts-jest` (backend) | **Implemented** — `WalletService`, `RentalsService` (21 tests, §15.2) |
| Integration/API tests | Jest + Supertest, real (test) Postgres | Not implemented |
| Frontend component tests | Not configured (no `@testing-library/react`, no Jest/Vitest in `apps/frontend`) | Not implemented |
| End-to-end tests | Not configured (Playwright is the natural fit, unused) | Not implemented |

## 15.2 Implemented Test Cases (Unit)

**Test file**: `apps/backend/src/wallet/wallet.service.spec.ts` — 11 tests

| TC ID | Test | Business rule verified |
|---|---|---|
| TC-001 | `getWallet` returns the balance and the 20 most recent transactions | API-023 response shape |
| TC-002 | `transfer` blocks the transfer when `transfersEnabled` is `false` | BR-043 |
| TC-003 | `transfer` blocks sending to your own email (case-insensitive) | BR-042 |
| TC-004 | `transfer` blocks the transfer when the balance is insufficient | BR-042 |
| TC-005 | `transfer` throws `NotFoundException` when the recipient does not exist | API-022 error path |
| TC-006 | `transfer` atomically debits the sender and credits the recipient on success | BR-042, atomicity |
| TC-007 | `handleDepositWebhook` rejects a webhook with an invalid signature before touching the database | §14.12 |
| TC-008 | `handleDepositWebhook` silently ignores a webhook for a payment id it has never seen | BR-041 |
| TC-009 | `handleDepositWebhook` does not re-credit a deposit that is already `FINISHED` (idempotency) | BR-041 — the core replay-safety guarantee |
| TC-010 | `handleDepositWebhook` only updates the pending status for a non-finished gateway status | BR-041 |
| TC-011 | `handleDepositWebhook` credits the balance, ledgers a `DEPOSIT` transaction, and marks the deposit `FINISHED` on success | BR-040, BR-041 |

**Test file**: `apps/backend/src/rentals/rentals.service.spec.ts` — 10 tests

| TC ID | Test | Business rule verified |
|---|---|---|
| TC-012 | `create` rejects an unknown service code | API-010 error path |
| TC-013 | `create` rejects an inactive service the same as an unknown one | BR-020 |
| TC-014 | `create` rejects when the service price exceeds the caller-supplied `max_price` | BR-020, `MAX_PRICE_EXCEEDED` |
| TC-015 | `create` rejects when the user cannot afford the service | BR-020, `NOT_ENOUGH_BALANCE` |
| TC-016 | `create` rejects once the user is at their concurrent-rental limit | BR-020, `TOO_MANY_ACTIVE_RENTALS` |
| TC-017 | `create` rejects when the active provider has no mapping for this service | BR-031 |
| TC-018 | `create` creates the rental at the service price and schedules the first poll — never charges up front | BR-001 ("no code, no charge") |
| TC-019 | `cancel` throws `NotFoundException` for a rental that does not belong to this user | API-012 error path |
| TC-020 | `cancel` refuses to cancel a rental that already resolved (RECEIVED/EXPIRED/etc.) | BR-012, `ACCESS_READY` |
| TC-021 | `cancel` cancels a `WAITING` rental at the provider and marks it `CANCELLED` — no charge | BR-012 |

All 21 tests pass (`docker compose exec backend npx jest --silent` → `Test Suites: 2 passed, 2 total / Tests: 21 passed, 21 total`, verified during this session).

**Test pattern used**: manual `jest.fn()` mock objects passed directly into `new WalletService(mockPrisma, mockGateway)` / `new RentalsService(...)`, not `@nestjs/testing`'s `TestingModule` — chosen for speed and directness at the service-logic level (`26-coding-standards.md` §26.6).

## 15.3 Priority Order for Remaining Test Coverage

Per `TESTING_STRATEGY.md` §3, unchanged:

1. ~~`WalletService`~~ — **done** (§15.2)
2. ~~`RentalsService`~~ — **done** (§15.2). `RentalPollingProcessor` itself (the BullMQ job body) is still untested.
3. `AuthService` — password hashing/verification, JWT issuance, `ADMIN_EMAILS` role-bootstrap logic, API key hashing/lookup. **Not yet implemented.**
4. `AdminUsersService` / `AdminServicesService` — balance adjustments and pricing changes. **Not yet implemented.**
5. `ApiKeyGuard` / `JwtAuthGuard` / `RolesGuard` — auth guard rejection paths. **Not yet implemented.**

## 15.4 Test Environment

Integration tests (once written) require a real (test) PostgreSQL instance — a separate `odosms_test` database, reset between runs, never the dev database (`TESTING_STRATEGY.md` §5). No such environment is currently provisioned.

## 15.5 CI Integration

Per `CICD_SPECIFICATION.md` §3 and `18-cicd.md`, the test suite is intended to run on every PR and gate merge into `dev`. **Status: not yet wired into an actual CI pipeline** — the 21 tests currently only run when a developer invokes them manually inside the `backend` container.

## 15.6 Action Items Before Production (restated from `TESTING_STRATEGY.md` §7)

1. ~~Write unit tests for `WalletService` and `RentalsService`~~ — **done**, this session.
2. Write unit tests for `AuthService`, `AdminUsersService`/`AdminServicesService`, and the three guards (§15.3).
3. Stand up the CI test stage so this coverage doesn't silently regress (`18-cicd.md`).
4. Add at least one end-to-end smoke test (signup → rent → wallet) before the first production release.
