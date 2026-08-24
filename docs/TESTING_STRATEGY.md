# odoSMS — Testing Strategy

## 1. Current state (honest baseline)

**Automated test coverage is currently 0%.** The NestJS scaffold's default `app.controller.spec.ts` was deleted (it tested the placeholder "Hello World" endpoint that no longer exists) and no replacement tests have been written for any of the Auth, Rentals, Wallet, Provider, or Admin modules. Everything verified so far (the full signup → login → rent → poll → charge flow, the legacy API, RBAC redirects) was verified **manually**, via curl, during the QA pass documented in the `backend/mahbub` "make the stack actually build and run" commit. That manual pass was valuable but is not repeatable or regression-proof — this document defines what replaces it.

## 2. Test types and where they apply

| Type | Tool | Scope |
|---|---|---|
| **Unit tests** | Jest (already configured per `apps/backend/package.json`) | Service-layer business logic in isolation, with Prisma/provider/gateway dependencies mocked |
| **Integration/API tests** | Jest + Supertest | Full HTTP request → NestJS module → (test) database round trip |
| **Frontend component tests** | (not yet configured — add `@testing-library/react` + Jest/Vitest when frontend logic grows past simple forms) | Form validation, conditional rendering (e.g. RBAC-aware nav) |
| **End-to-end tests** | (not yet configured — Playwright is the natural fit given Next.js) | Full browser flows: signup → dashboard → rent → wallet |

At MVP scale, **unit + integration tests on the backend are the priority** — that's where the money logic lives. Frontend and E2E tests matter more once the UI stabilizes past its current MVP form.

## 3. Priority order (highest business risk first)

1. **`WalletService`** — balance arithmetic, transfer atomicity, deposit webhook idempotency (a replayed IPN call must not double-credit a balance).
2. **`RentalsService` + `RentalPollingProcessor`** — the "no code, no charge" guarantee is the entire business model's trust mechanism; a bug here either loses revenue (charging nothing on a received code) or breaks the core promise (charging without delivery).
3. **`AuthService`** — password hashing/verification, JWT issuance, the `ADMIN_EMAILS` role-bootstrap logic, API key hashing/lookup.
4. **`AdminUsersService` / `AdminServicesService`** — balance adjustments and service pricing changes are admin-trusted but still need correctness tests (an off-by-one in a balance adjustment is still real money).
5. **`ApiKeyGuard` / `JwtAuthGuard` / `RolesGuard`** — auth bugs here mean either locked-out legitimate users or, worse, unauthorized access.

Everything else (Services listing, Provider health display, static pages) is lower risk and can have thinner coverage.

## 4. What "good coverage" means here — beyond the happy path

For each module in §3, tests must cover:
- **Success path** (the case manually verified during QA).
- **Insufficient balance** (`NOT_ENOUGH_BALANCE`), **unknown/inactive service** (`BAD_SERVICE`), **max-price exceeded** (`MAX_PRICE_EXCEEDED`) — all three already have distinct error codes in `RentalsService`/`LegacyApiController`; each needs a test asserting the *right* one fires.
- **Concurrency limit** — renting past `rentalLimit` active rentals must be rejected (`TOO_MANY_ACTIVE_RENTALS`).
- **Banned user** — `AuthService.login` and any rental/wallet action should reject a `isBanned: true` account.
- **Self-transfer and transfers-disabled** — `WalletService.transfer`'s two guard clauses.
- **Invalid/expired session** — a request with a tampered or expired JWT must 401, not silently degrade.
- **Invalid API key** and **banned user via legacy API** — `ApiKeyGuard`'s two rejection paths.
- **Webhook replay / bad signature** — a NOWPayments webhook with an invalid HMAC must be rejected outright (`WalletController.handleWebhook`), and a *valid* webhook replayed twice must not double-credit (`WalletService.handleDepositWebhook` already checks `deposit.status === 'FINISHED'` — this exact branch needs a test, since it's the idempotency guarantee).
- **Provider failure** — `MockProviderAdapter` makes this easy to simulate; a real provider timeout/error should surface as a clean rejection, not an unhandled exception.

## 5. Test environment

Integration tests need a real (test) PostgreSQL instance, not a mock — Prisma's behavior (unique constraints, cascading relations, transaction semantics) is part of what's being verified. Use a separate `odosms_test` database (or a disposable Dockerized Postgres in CI) reset between test runs, never the dev database.

## 6. CI integration

Per `CICD_SPECIFICATION.md` §3, the test suite runs on every PR and must pass before merge into `dev`. Until real coverage exists, the CI test stage should still run (reporting "0 tests" rather than being omitted) so the gap stays visible in every PR rather than being forgotten.

## 7. Action items before production

1. Write unit tests for the five modules in §3, covering the edge cases in §4 — this is the single highest-leverage engineering task before real money flows through the system unattended.
2. Stand up the CI test stage (`CICD_SPECIFICATION.md`) so this coverage doesn't silently regress.
3. Add at least one end-to-end smoke test (signup → rent → wallet) before the first production release, as a final safety net beyond unit tests.
