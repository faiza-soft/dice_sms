# odoSMS — Testing Strategy

## 1. Current state (honest baseline)

**120 automated tests across 12 spec files today** (`npx jest` in `apps/backend`): every §3 priority module (`WalletService`, `RentalsService`, `AuthService`, `AdminUsersService`/`AdminServicesService`, the auth guards) is covered, plus every provider adapter that makes real outbound HTTP calls (`sms-man`, `tellabot`, `getatext`) and `MailService`'s Postmark/Gmail/log fallback chain. Still genuinely 0% covered: `RentalPollingProcessor` itself (only the `RentalsService` methods it calls are tested), `loginWithGoogle`, the rest of the admin services (payments/referrals/fraud), and the entire frontend. Everything else continues to rely on manual curl verification, same as the original QA pass this document describes below.

## 2. Test types and where they apply

| Type | Tool | Scope |
|---|---|---|
| **Unit tests** | Jest (already configured per `apps/backend/package.json`) | Service-layer business logic in isolation, with Prisma/provider/gateway dependencies mocked |
| **Integration/API tests** | Jest + Supertest | Full HTTP request → NestJS module → (test) database round trip |
| **Frontend component tests** | (not yet configured — add `@testing-library/react` + Jest/Vitest when frontend logic grows past simple forms) | Form validation, conditional rendering (e.g. RBAC-aware nav) |
| **End-to-end tests** | (not yet configured — Playwright is the natural fit given Next.js) | Full browser flows: signup → dashboard → rent → wallet |

At MVP scale, **unit + integration tests on the backend are the priority** — that's where the money logic lives. Frontend and E2E tests matter more once the UI stabilizes past its current MVP form.

## 3. Priority order (highest business risk first)

1. ~~**`WalletService`**~~ — done (`wallet.service.spec.ts`): balance arithmetic, transfer atomicity, deposit webhook idempotency, including the conditional-update race-safety path.
2. ~~**`RentalsService`**~~ — done (`rentals.service.spec.ts`): the "no code, no charge" guarantee's rejection paths and happy path. `RentalPollingProcessor` itself (the BullMQ processor wrapping these calls) is still untested directly.
3. ~~**`AuthService`**~~ — done (`auth.service.spec.ts`, 26 tests): password hashing/verification (real argon2, not mocked), JWT issuance, the `ADMIN_EMAILS` role-bootstrap logic, API key hashing/lookup, 2FA, password reset, ban enforcement, forgotPassword's email-enumeration-safety guarantee. `loginWithGoogle` is not covered (would need mocking google-auth-library's `OAuth2Client`) — lower risk, since Google has already verified the email.
4. ~~**`AdminUsersService` / `AdminServicesService`**~~ — done (`admin-users.service.spec.ts`, `admin-services.service.spec.ts`): balance-adjustment correctness (credit/debit/no-op-when-omitted/no-op-when-zero), the provider-mapping resolution bug this file's own docstring describes fixing, and the rental-history delete guard.
5. ~~**`ApiKeyGuard` / `JwtAuthGuard` / `RolesGuard`**~~ — done. `ApiKeyGuard`/`RolesGuard` each have their own spec; `JwtAuthGuard` itself is a one-line Passport wrapper with no logic of its own, so `jwt.strategy.spec.ts` covers the real risk behind it instead — the session-revocation (`tokenVersion`) and live ban/delete re-check in `JwtStrategy.validate()`.

All five §3 priorities are now covered. Next-highest-value gaps, not yet written: `RentalPollingProcessor` itself (point 2 above), `loginWithGoogle` (point 3), and the rest of the admin services (payments, referrals, fraud) — all lower-risk than what's covered so far.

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
