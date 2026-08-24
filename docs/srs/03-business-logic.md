# 03 — Business Logic Documentation

Every rule below is extracted directly from the implemented, verified system (`apps/backend/src`). This document does not alter, simplify, or reinterpret any rule — it is a precise record of approved behavior. Each rule has a unique ID (`BR-XXX`) for traceability.

## 3.1 Core Business Model

**BR-001 — Pay-on-receipt only.** A user's balance is debited for a rental **only** when a verification code is confirmedly received (`RentalStatus.RECEIVED`). No balance hold, deduction, or reservation occurs at rental-creation time. Source: `RentalPollingProcessor.process()`.

**BR-002 — No charge on expiry or cancellation.** If a rental expires (no code within the window) or is cancelled while `WAITING`, no charge occurs, ever. Source: `RentalPollingProcessor` (expiry branch), `RentalsService.cancel`.

## 3.2 Rental Status Lifecycle

**BR-010 — Status set.** A rental has exactly one status at a time, from: `WAITING`, `RECEIVED`, `CANCELLED`, `EXPIRED`, `FINISHED`. Source: `RentalStatus` enum, `schema.prisma`.

**BR-011 — Terminal states are immutable.** Only `WAITING` is a non-terminal state. Once a rental reaches `RECEIVED`, `CANCELLED`, `EXPIRED`, or `FINISHED`, its status does not change again. (`FINISHED` is defined in the schema/enum; no controller or service path currently sets a rental to `FINISHED` — see Clarification C-01 below.)

**BR-012 — Cancellation guard.** A rental may only be cancelled while `status === WAITING`. Attempting to cancel a rental in any other status is rejected with error code `ACCESS_READY`. Source: `RentalsService.cancel`.

**BR-013 — Automatic status polling.** A background worker checks each `WAITING` rental's status with the active provider approximately every 3 seconds (`POLL_INTERVAL_MS = 3000`) until it resolves (code received) or its `expiresAt` timestamp passes. Source: `RentalPollingProcessor`.

**BR-014 — Expiry check precedes provider poll.** On each poll cycle, the worker first checks whether `expiresAt` has passed; if so, the rental is marked `EXPIRED` and the provider is not polled that cycle. Source: `RentalPollingProcessor.process()`.

## 3.3 Rental Creation — Validation Order

**BR-020 — Validation sequence (exact order as implemented).** For a rental creation request, the following checks run in this exact order, each short-circuiting on failure:
1. Service must exist and be active (else `NOT_FOUND: "Unknown or inactive service"`).
2. If `maxPriceCents` supplied, service price must not exceed it (else `BAD_REQUEST: MAX_PRICE_EXCEEDED`).
3. User must have sufficient balance (`balanceCents >= service.basePriceCents`) (else `BAD_REQUEST: NOT_ENOUGH_BALANCE`).
4. User's count of `WAITING` rentals must be below `rentalLimit` (else `BAD_REQUEST: TOO_MANY_ACTIVE_RENTALS`).
5. The active provider must have a `ProviderServiceMap` entry for this service (else `NOT_FOUND: "Service not available from the active provider"`).

Source: `RentalsService.create`. This exact order is significant for API-consumer error handling — do not reorder without updating `09-api-documentation.md` and `15-testing.md`'s test cases.

**BR-021 — Rental cost is the retail price, never the wholesale cost.** `Rental.costCents` is always set to `Service.basePriceCents`. The provider's wholesale cost (`ProviderServiceMap.providerCostCents`) is never charged to the user; it exists only for admin margin visibility. Source: `RentalsService.create`.

**BR-022 — Concurrency limit is per-user, admin-adjustable.** Default `User.rentalLimit = 20`. An admin may change this per-user via `AdjustUserDto.rentalLimit`. Source: `schema.prisma` (`User.rentalLimit @default(20)`), `AdminUsersService.adjust`.

## 3.4 Provider Selection

**BR-030 — Single active-provider selection at request time.** `ProviderRouterService.getPrimary()` returns one configured adapter (mode-selected: `mock` in local dev, `SmsManAdapter` when `PROVIDER_MODE=live`). Every rental in the current release is fulfilled by this single active provider. Automatic multi-provider failover is architecturally planned (interface-level) but not implemented — see Clarification C-02.

**BR-031 — Provider-service mapping is required, not inferred.** A service can only be rented if an explicit `ProviderServiceMap` row exists linking it to the currently active provider account. There is no fallback or auto-mapping.

## 3.5 Wallet & Ledger

**BR-040 — Every balance change produces exactly one ledger row per account affected.** `Transaction` is append-only; no update or delete path exists for it in the codebase. Types: `DEPOSIT`, `TRANSFER_IN`, `TRANSFER_OUT`, `RENTAL_CHARGE`, `RENTAL_REFUND`, `REFERRAL_COMMISSION`, `ADMIN_ADJUSTMENT`. (Note: `RENTAL_REFUND` and `REFERRAL_COMMISSION` are defined in the schema enum but no current service path creates a transaction of either type — see Clarification C-03.)

**BR-041 — Deposit flow.** (a) User requests a deposit amount ≥ $1.00. (b) A `PendingDeposit` row is created with `status = WAITING` and the gateway's `gatewayPaymentId`. (c) The gateway later POSTs a webhook; its HMAC signature is verified before any further processing. (d) If the webhook's payment id is unknown to the system, it is silently ignored (gateways retry IPNs; this is expected, not an error). (e) If the matching `PendingDeposit.status` is already `FINISHED`, the webhook is a no-op (idempotency guard). (f) If the webhook's status is not `finished`, only `PendingDeposit.status` is updated (mapped via a fixed status table: waiting/confirming/finished/failed/expired). (g) On a `finished` status, in one atomic transaction: increment `User.balanceCents` by the webhook's `priceAmountCents`, create a `DEPOSIT` transaction with the resulting balance, and set `PendingDeposit.status = FINISHED`. Source: `WalletService.createDeposit`, `WalletService.handleDepositWebhook`.

**BR-042 — Transfer preconditions (all must hold).** (a) Sender's `transfersEnabled` must be `true` (default `false` — an explicit opt-in). (b) Recipient email (case-insensitive) must not equal the sender's own email. (c) Sender's balance must be ≥ the transfer amount. (d) A user with the recipient email must exist. Violating (a) → `TRANSFERS_DISABLED`; (b) → `CANNOT_TRANSFER_TO_SELF`; (c) → `NOT_ENOUGH_BALANCE`; (d) → 404 Not Found. Source: `WalletService.transfer`.

**BR-043 — Transfer is atomic and bidirectionally ledgered.** A successful transfer, in one database transaction: decrements the sender's balance, increments the recipient's balance, and creates two `Transaction` rows (`TRANSFER_OUT` for the sender with a negative amount, `TRANSFER_IN` for the recipient with a positive amount), each carrying the counterparty's email in `meta`.

## 3.6 Admin Adjustments

**BR-050 — Every admin balance/ban/limit change is dual-recorded.** An admin adjustment to a user's balance, ban status, or rental limit is written to (a) the `AdminAuditLog` table (who, what action, target, metadata) and, if a balance change was included, (b) a `Transaction` row of type `ADMIN_ADJUSTMENT`. Source: `AdminUsersService.adjust`.

**BR-051 — Service creation always maps to the currently active provider.** Creating a new service via the admin API automatically creates its `ProviderServiceMap` against whichever `ProviderAccount` currently has `isActive = true` and the lowest `priority` value — never a provider chosen by the caller. Source: `AdminServicesService.create`.

## 3.7 Authentication & Role Logic

**BR-060 — Role is derived, not stored.** There is no `role` column on `User`. At login/signup, a user's role is computed as `admin` if their email (case-insensitive) appears in the comma-separated `ADMIN_EMAILS` environment variable, else `user`. This is re-evaluated on every login/signup — an env change takes effect on the affected user's next login, not immediately. Source: `AuthService.roleOf`.

**BR-061 — Banned users cannot log in.** `AuthService.login` rejects with 401 if `User.isBanned === true`, before issuing a session. Note: this check exists at login time; it is not separately re-checked on every subsequent authenticated request within an already-issued JWT's validity window — see Clarification C-04.

**BR-062 — API keys are never stored in recoverable form.** An API key shown to a user is `odosms_` + 24 random bytes (hex). Only its SHA-256 hash is persisted (`User.apiKeyHash`), used for exact-match lookup, not bcrypt/argon2 (deliberately — see rationale comment in `AuthService`, high-entropy tokens vs. low-entropy passwords). Regenerating a key overwrites the previous hash, invalidating the old key immediately.

## 3.8 Legacy API Error Mapping

**BR-070 — Legacy API translates internal errors to fixed string codes**, never passing through raw exception messages: `MAX_PRICE_EXCEEDED`, `NO_BALANCE` (maps from `NOT_ENOUGH_BALANCE`), `TOO_MANY_ACTIVE_RENTALS`, `BAD_SERVICE`, and a catch-all `NO_NUMBERS` for any other rental-creation failure. Source: `LegacyApiController.mapRentalError`.

**BR-071 — `setStatus` action=8 (cancel) failure is swallowed into `ACCESS_READY`.** If cancellation fails for any reason via the legacy API (e.g. rental already resolved), the response is `ACCESS_READY` rather than an error — mirroring the sms-activate convention that a non-cancellable rental means "the code is already available/resolved." Source: `LegacyApiController.setStatus`.

## 3.9 Referral Logic (Data Model Present, Feature Not Active)

**BR-080 (Not yet enforced in application logic)** — A `referralCode` is generated per user at creation (`cuid()` default) and a signup may optionally supply a `referralCode` to link `referredById`. No commission calculation, cap enforcement, attribution-window logic, or payout mechanism exists yet in code, though the `Referral` table and its fields (`totalEarnedCents`) exist in the schema. The commission percentage, cap amount, and attribution window described in `docs/REQUIREMENTS.md` §2.5 (5%, $1,000 cap, 40-day window) are **approved target values for when this feature is built**, not currently enforced. **Clarification Required**: confirm these values remain approved before Phase 2 implementation begins.

## Clarifications Required / Open Items

| ID | Item | Why it matters |
|---|---|---|
| C-01 | No code path sets a rental to `FINISHED`. | `FINISHED` exists as a status option and is referenced in the frontend as a Phase 2 "mark as done" action for multi-SMS services — confirm whether this needs a business rule defined now or is correctly deferred. |
| C-02 | No automatic provider failover exists. | `ProviderRouterService` currently returns a single fixed adapter. ADR-003 treats multi-provider failover as launch-blocking for full production; confirm current single-provider operation is acceptable for the present release stage. |
| C-03 | `RENTAL_REFUND` and `REFERRAL_COMMISSION` transaction types are unused. | Confirm whether a refund flow (e.g. admin-initiated) is in scope now or deferred with the referral feature. |
| C-04 | Ban status is checked at login, not per-request. | A user banned mid-session remains able to use their existing JWT until it expires (7 days) or is manually invalidated. Confirm whether this is acceptable or whether a real-time ban check is required. |
