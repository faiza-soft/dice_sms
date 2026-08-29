# Testing Documentation

## Current State (Honest Baseline)

**36 automated tests, across 4 spec files, all in the backend.** No frontend or mobile-bff test files exist. This is real, verified, passing coverage — not a claim of comprehensive testing.

```
docs/09-testing $ docker compose exec backend npm test
Test Suites: 4 passed, 4 total
Tests:       36 passed, 36 total
```

## Test Location &amp; How to Run

| Type | Tool | Location | Command |
|---|---|---|---|
| Unit tests | Jest | `apps/backend/src/**/*.spec.ts` | `docker compose exec backend npm test` |
| Coverage report | Jest | same | `docker compose exec backend npm run test:cov` |
| E2E | Jest (configured, unused) | `apps/backend/test/jest-e2e.json` | `docker compose exec backend npm run test:e2e` — **no e2e spec files exist yet** |
| Frontend component tests | — | — | **Not implemented** — no testing library configured |
| Mobile-bff tests | — | — | **Not implemented** |

## What's Actually Covered

### `RentalsService` (11 tests) — the "no code, no charge" guarantee

- Rejects: unknown service code, inactive service, price above the caller's `maxPriceCents`, insufficient balance, at the concurrent-rental limit, no active provider mapped to the service.
- **Provider failover:** falls over to the next active provider when the first errors; rejects only when *every* active provider fails.
- **The core guarantee itself:** creates the rental at the service's price and schedules the first poll **without charging up front**.
- Cancel: rejects a rental that isn't the caller's; refuses to cancel one that already resolved; cancels a `WAITING` rental at the specific provider that actually fulfilled it, with no charge.

### `WalletService` (11 tests) — the money-handling core

- `getWallet`: returns balance, the 20 most recent transactions, and the real aggregate totals/counts (not just a count of the 20 shown).
- `transfer`: blocks when `transfersEnabled` is false; blocks self-transfer (case-insensitive email match); blocks on insufficient balance; 404s an unknown recipient; **atomically** debits sender and credits recipient on success.
- `handleDepositWebhook`: rejects an invalid signature *before touching the database*; silently ignores a webhook for an unrecognized payment id; **does not re-credit an already-`FINISHED` deposit (idempotency)**; only updates pending status for a non-finished gateway status; credits balance + ledgers a `DEPOSIT` transaction + marks the deposit `FINISHED` on real success.

### `TellabotAdapter` (10 tests) — one provider adapter, in isolation

Balance conversion, number assignment, status-code mapping (`Reserved`→waiting, `Completed`→fetch the code via `read_sms`, `Rejected`/`Timed Out`/unknown-id→cancelled), and that a provider-side cancel failure doesn't throw.

### `NormalizeEmail` decorator (3 tests)

Lowercases/trims an email before validation runs; still rejects a genuinely malformed email after normalization; passes non-string input through untouched (leaves rejection to the validator, not this decorator).

## What's Not Covered (Real Gaps)

- `AuthService` — password hashing/verification, JWT issuance, 2FA enable/verify, the `ADMIN_EMAILS` role-bootstrap path, API key hashing/lookup: **no tests**.
- `AdminUsersService`/`AdminServicesService` and every other admin service: **no tests** — balance adjustments and pricing changes are admin-trusted but untested.
- `ApiKeyGuard`/`JwtAuthGuard`/`RolesGuard`: **no tests** in isolation (their behavior is only implicitly exercised through the tested services above, not directly).
- `MockProviderAdapter`, `SmsManAdapter`: **no dedicated spec file** (unlike `TellabotAdapter`).
- Every frontend component, hook, and page: **no tests**.
- End-to-end (full HTTP → database round trip): **no integration tests exist** — the configured `test:e2e` script has nothing to run.

## Test Environment

Existing tests mock Prisma/gateway/provider dependencies directly (no real test database is spun up) — they are true unit tests of business logic, not integration tests. A real integration-test database (separate from dev, e.g. `odosms_test`) is **not currently configured**.

## Recommended Priority for New Tests

1. `AuthService` — the highest-risk untested module (password/JWT/2FA/role-bootstrap logic).
2. `AdminUsersService.adjust` / `AdminPaymentsService.refundRental` — real-money admin mutations with an audit-log side effect, currently unverified by any test.
3. A first end-to-end smoke test (signup → rent → wallet) once a test database is wired up.
