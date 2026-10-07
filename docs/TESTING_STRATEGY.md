# odoSMS — Testing Strategy

## 1. Current state (honest baseline)

**Backend: 150 automated tests across 15 spec files** (`npx jest` in `apps/backend`): every §3 priority module is covered, plus `RentalPollingProcessor` (the "no code, no charge" guarantee's other half — charging only happens on code receipt, never at rental creation), `loginWithGoogle`, `AdminPaymentsService.refundRental` (the one real money-movement path outside Wallet/Rentals), `WebhookDeliveryService` (SSRF-guard integration, HMAC signature shape, and that every failure mode returns a clean result instead of throwing), every provider adapter that makes real outbound HTTP calls (`sms-man`, `tellabot`, `getatext`), and `MailService`'s Postmark/Resend/log fallback chain. Still genuinely 0% covered on the backend: `AdminReferralsService` (a single trivial read/search method — low risk) and `FraudDetectionCron` (can't be imported directly by Jest — `@nestjs/schedule` ships ESM and errors on `export`; verified live against the real DB instead, see `known-limitations.md`).

**Frontend: 40 automated tests across 7 spec files, just started** (`npx jest` in `apps/frontend`, via `next/jest`) — `formatPrice`/`formatDate`; every page's `Modal`/`ConfirmDialog` dialog pair; `TablePagination`'s range math and page-input clamp-and-commit logic; `SearchInput`'s form-vs-instant-filter modes and clear-button visibility rule; `ToggleSwitch`; and `RoleGuard` (the client/admin role-mismatch redirect, with `next/navigation` and `sonner` mocked). All picked for being shared across many pages, so a bug there is maximally wide-blast-radius. The overwhelming majority of the frontend — every page, every admin `*Client.tsx` component, all form validation — is still untested; this is a beachhead, not real coverage yet.

**E2E: 1 real end-to-end test** (`apps/frontend/e2e/`, Playwright — `npm run test:e2e` in `apps/frontend`, real browser against the real running dev stack, no mocking at any layer): signup → email verification → login → fund wallet → rent a real number against the real mock provider → wait for it to actually deliver a code → confirm the balance debit. Two deliberate DB backdoors (email verification, wallet funding — this environment has no real SMTP or crypto deposit gateway to do either through the UI); everything else goes through the UI exactly as a user would. **Not wired into CI** — it needs the full docker-compose stack (backend, Postgres, Redis, RabbitMQ) running, which the CI runners don't have; it's a manual/pre-release check, not a PR gate. Finding and fixing this was itself the test's first real payoff: it caught a genuine bug in `RentalsClient.tsx` — the "real-time" Rentals table never actually updated after renting or after a code arrived, because it read from its own `history` state, decoupled from the store `useRentalsStore` polls; fixed with a plain 3s background refetch, see the commit history.

Everything not listed above continues to rely on manual curl/browser verification, same as the original QA pass this document describes below.

## 2. Test types and where they apply

| Type | Tool | Scope |
|---|---|---|
| **Unit tests** | Jest (already configured per `apps/backend/package.json`) | Service-layer business logic in isolation, with Prisma/provider/gateway dependencies mocked |
| **Integration/API tests** | Jest + Supertest | Full HTTP request → NestJS module → (test) database round trip |
| **Frontend component tests** | Jest + `@testing-library/react` (`apps/frontend/jest.config.ts`, via `next/jest`) — 3 spec files, 15 tests today (`format.spec.ts`, `ConfirmDialog.spec.tsx`, `Modal.spec.tsx`) | Shared components used across many pages first (a bug there is the widest-blast-radius kind); form validation and conditional rendering (e.g. RBAC-aware nav) next |
| **End-to-end tests** | Playwright (`apps/frontend/e2e/`, `npm run test:e2e`) | Full browser flows: signup → dashboard → rent → wallet (1 test today) |

At MVP scale, **unit + integration tests on the backend are the priority** — that's where the money logic lives. Frontend and E2E tests matter more once the UI stabilizes past its current MVP form.

## 3. Priority order (highest business risk first)

1. ~~**`WalletService`**~~ — done (`wallet.service.spec.ts`): balance arithmetic, transfer atomicity, deposit webhook idempotency, including the conditional-update race-safety path.
2. ~~**`RentalsService`**~~ — done (`rentals.service.spec.ts`): the "no code, no charge" guarantee's rejection paths and happy path. `RentalPollingProcessor` itself (the BullMQ processor wrapping these calls) is still untested directly.
3. ~~**`AuthService`**~~ — done (`auth.service.spec.ts`, 32 tests): password hashing/verification (real argon2, not mocked), JWT issuance, the `ADMIN_EMAILS` role-bootstrap logic, API key hashing/lookup, 2FA, password reset, ban enforcement, forgotPassword's email-enumeration-safety guarantee, and `loginWithGoogle` (`google-auth-library`'s `OAuth2Client` mocked).
4. ~~**`AdminUsersService` / `AdminServicesService`**~~ — done (`admin-users.service.spec.ts`, `admin-services.service.spec.ts`): balance-adjustment correctness (credit/debit/no-op-when-omitted/no-op-when-zero), the provider-mapping resolution bug this file's own docstring describes fixing, and the rental-history delete guard.
5. ~~**`ApiKeyGuard` / `JwtAuthGuard` / `RolesGuard`**~~ — done. `ApiKeyGuard`/`RolesGuard` each have their own spec; `JwtAuthGuard` itself is a one-line Passport wrapper with no logic of its own, so `jwt.strategy.spec.ts` covers the real risk behind it instead — the session-revocation (`tokenVersion`) and live ban/delete re-check in `JwtStrategy.validate()`.

All five §3 priorities are now covered, plus the next-highest-value gaps identified while closing them out: `RentalPollingProcessor` (`rental-polling.processor.spec.ts`, 11 tests — the polling/charging half of priority #2's guarantee), `AdminPaymentsService.refundRental` (`admin-payments.service.spec.ts`), and `WebhookDeliveryService` (`webhook-delivery.service.spec.ts`).

Everything else (Services listing, Provider health display, static pages, `AdminReferralsService`) is lower risk and can have thinner coverage.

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

`.github/workflows/ci.yml` runs both suites (`npm test` in `apps/backend` and `apps/frontend`) on every pull request and every push to `main` — see [`../08-devops/ci-cd.md`](../08-devops/ci-cd.md).

## 7. Action items before production

1. ~~Write unit tests for the five modules in §3~~ — done, see §1/§3 above.
2. ~~Stand up the CI test stage~~ — done, see §6 above.
3. ~~Add at least one end-to-end smoke test (signup → rent → wallet)~~ — done, see §1. Playwright, `apps/frontend/e2e/`.
