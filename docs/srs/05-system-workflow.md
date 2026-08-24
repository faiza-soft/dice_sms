# 05 — System Workflow Documentation

Each workflow lists preconditions, steps, and outcomes (success and failure), matching the implemented behavior exactly. Sequence corresponds to `RES`/`BR`/`API` IDs defined elsewhere in this package.

## 5.1 User Registration

**Precondition**: none (GUEST).

1. User submits email + password (≥ 8 chars) to `API-001` (`POST /auth/signup`), optionally with a `referralCode`.
2. System checks the email is not already registered (BR — `AuthService.signup`). If it is → `409 Conflict`.
3. Password is hashed with argon2.
4. If a `referralCode` was supplied and matches an existing user, the new account's `referredById` is set (no commission logic runs yet — see BR-080).
5. A `User` row is created with `balanceCents = 0`, `rentalLimit = 20`, `transfersEnabled = false`.
6. Role is derived per BR-060 and a JWT is issued.
7. Frontend receives `{ user }` and the backend response sets the `odosms_token` httpOnly cookie.
8. User is redirected to `/dashboard`.

**Failure paths**: duplicate email → 409; validation failure (bad email format, short password) → 400.

## 5.2 Login

1. User submits email + password to `API-002` (`POST /auth/login`).
2. System looks up the user by email. Not found → `401 Unauthorized` ("Invalid email or password" — deliberately identical message to a wrong-password case, to avoid user enumeration).
3. Password verified against the argon2 hash. Mismatch → same 401.
4. `isBanned` checked (RES-003). If true → 401 ("This account has been suspended").
5. Role derived (BR-060), JWT issued, cookie set.
6. Frontend redirects to the `?redirect=` target if present (set by `proxy.ts` when the user was bounced from a protected page), else `/dashboard`.

## 5.3 Rent a Number (Core Workflow)

**Precondition**: valid session (USER) or valid API key (API-USER).

1. Client submits `serviceCode` (+ optional `areaCode`, `carrier`, `maxPriceCents`) to `API-010` (`POST /rentals`) or the legacy `getNumber` action.
2. Backend runs the BR-020 validation sequence (service active → max-price → balance → concurrency limit → provider mapping exists). Any failure short-circuits with the corresponding error (see `03-business-logic.md` §3.3).
3. On success, the active provider adapter is called to obtain a real (or mock, in dev) phone number.
4. A `Rental` row is created: `status = WAITING`, `costCents = service.basePriceCents`, `expiresAt = now + service.rentMinutes`.
5. A polling job is enqueued (BullMQ, 3-second delay).
6. Response returns the rental id, phone number, and `WAITING` status. **No charge has occurred yet.**
7. *(Background, repeating)*: the polling worker checks `expiresAt` first (BR-014); if passed, sets `EXPIRED` and stops. Otherwise it polls the provider.
   - If the provider reports a code: in one transaction, an `SmsCode` row is created, the rental is set `RECEIVED`, the user's balance is decremented by `costCents`, a `RENTAL_CHARGE` transaction is ledgered, and a `sms.received` event is published to RabbitMQ. Polling stops (terminal state).
   - If the provider reports cancelled: rental set `CANCELLED`, polling stops.
   - If still waiting and not expired: another poll job is enqueued 3 seconds later.
8. Client polls `API-011` (`GET /rentals`) or the legacy `getStatus` action to observe the live status until it resolves.

**User-initiated cancellation** (parallel path): client calls `API-012` (`POST /rentals/:id/cancel`) or legacy `setStatus&status=8`. Allowed only while `WAITING` (BR-012); the provider is told to cancel, and the rental is set `CANCELLED`. No charge.

## 5.4 Wallet Deposit

1. User requests a deposit amount (≥ $1.00) via `API-020` (`POST /wallet/deposit`).
2. Backend calls the payment gateway to create a payment, receiving a `gatewayPaymentId` and a pay-to address/amount.
3. A `PendingDeposit` row is created (`status = WAITING`), keyed on `gatewayPaymentId`.
4. Response returns the payment address/amount to the client for the user to pay externally (outside the system).
5. *(Asynchronous, external)*: the user sends the crypto payment via their own wallet.
6. The gateway POSTs a webhook to `API-021` (`POST /wallet/deposit/webhook`) with the raw body signed via HMAC.
7. Backend verifies the signature before trusting the payload (invalid signature → rejected outright, no state change).
8. Backend looks up the matching `PendingDeposit` by `gatewayPaymentId`. Unknown id → ignored (webhook retries are normal). Already `FINISHED` → ignored (idempotency, BR-041e).
9. Non-`finished` gateway status → only the pending status is updated.
10. `finished` status → atomically: balance incremented, `DEPOSIT` transaction ledgered, `PendingDeposit` marked `FINISHED`.

## 5.5 Wallet Transfer

1. Sender submits recipient email + amount to `API-022` (`POST /wallet/transfer`).
2. BR-042 preconditions checked in order: `transfersEnabled` → self-transfer → sufficient balance → recipient exists.
3. On success, atomically: sender debited, recipient credited, two `Transaction` rows created (`TRANSFER_OUT`/`TRANSFER_IN`).
4. Response: `{ success: true }`.

## 5.6 Admin: Adjust a User

1. Admin (authenticated, `role = admin`) submits a balance delta and/or `isBanned` and/or `rentalLimit` change to `API-052` (`PATCH /admin/users/:id`).
2. Backend applies the changes to the `User` row. If a balance delta was included, a `Transaction` of type `ADMIN_ADJUSTMENT` is also created with the resulting balance.
3. An `AdminAuditLog` row is written recording the acting admin's id, the action (`user.adjust`), the target user id, and the change payload.
4. If the user was just banned, their **current session remains valid until it expires** — see Clarification C-04 in `03-business-logic.md`; there is no forced logout.

## 5.7 Admin: Create/Update a Service

1. Admin submits service details (+ provider's native service code and wholesale cost) to `API-050` (`POST /admin/services`).
2. Backend rejects if the code is already in use (409).
3. Backend resolves the currently active provider (lowest `priority` among `isActive = true` accounts) — the admin does not choose the provider directly (BR-051).
4. A `Service` row and its `ProviderServiceMap` row are created together.
5. An `AdminAuditLog` entry is written (`service.create`).
6. Updates (`API-051`, `PATCH /admin/services/:id`) follow the same audit-logging pattern (`service.update`).

## 5.8 Logout

**Clarification Required (C-07)**: A `/api/auth/logout` frontend route exists (clears the session cookie) but there is no corresponding backend session-invalidation endpoint — the JWT itself remains valid (stateless token) until its 7-day expiry even after "logout." Confirm whether server-side token revocation (e.g. a denylist) is required, or whether cookie-clearing is the approved behavior for this release.

## 5.9 Notification Workflow (Partial — see `24-notification-system.md`)

1. On a rental reaching `RECEIVED` (step 5.3.7), the backend publishes a `sms.received` domain event to the `odosms.events` RabbitMQ topic exchange.
2. The mobile-BFF's push consumer is designed to subscribe to this event and dispatch a push notification — but the backend endpoint it depends on (`GET /push-devices/by-user/:userId`) does not exist yet, so **no actual notification is delivered in the current release**. This is a known, documented gap (`MASTER_PLAN.md` §2.19), not a workflow this document invents a resolution for.

## 5.10 Reporting

**Clarification Required (C-08)**: No dedicated "reporting" workflow (scheduled/exportable reports) exists beyond the live Admin Overview stats (`API-053`) and the read-only Admin Payments feed (`API-054`). If scheduled/exportable reporting is a requirement, it must be raised as a new approved requirement.
