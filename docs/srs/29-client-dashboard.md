# 29 — Client/User Dashboard Documentation

All routes below live under the `(client)` route group, requiring any authenticated user (`USER` or `ADMIN` role — an admin can use the client dashboard exactly as a regular user would, in addition to the admin screens in `28-admin-dashboard.md`).

## 29.1 `/dashboard` — Core Screen

This is the primary product surface — where a user rents a number and watches for the SMS code.

- **Rent a number form**: submits to API-010 `POST /rentals` with `serviceCode` (required) and optional `areaCode`, `carrier`, `maxPriceCents`. On the specific documented error codes (`MAX_PRICE_EXCEEDED`, `NOT_ENOUGH_BALANCE`, `TOO_MANY_ACTIVE_RENTALS`, unknown/inactive service, no provider mapping — `09-api-documentation.md` API-010) the form is expected to surface the corresponding message rather than a generic failure.
- **Live rental table**: lists the user's rentals (API-011 `GET /rentals`, up to 50, most recent first). The client polls this endpoint every 3 seconds (`22-performance-scalability.md` §22.7) to reflect status transitions (`WAITING` → code received → `RECEIVED`) without a manual refresh, matching the backend's own ~3-second polling cadence against the provider (BR — `05-system-workflow.md` "Rent a Number" workflow).
- **Cancel action**: available per-row while a rental is `WAITING`, calls API-012 `POST /rentals/:id/cancel` (BR-012) — the UI is expected to disable/hide this action once a rental has left the `WAITING` state, since the backend will reject it with `400 ACCESS_READY` otherwise.
- **Service list**: populated from the public API-030 `GET /services` (active services only).

## 29.2 `/wallet` — Balance, Deposit, Transfer, History

- **Balance display + transaction history**: API-023 `GET /wallet` (balance in cents, 20 most recent transactions).
- **Deposit flow**: submits to API-020 `POST /wallet/deposit` (minimum 100 cents) and displays the returned crypto payment address/amount/currency for the user to send funds to; the balance credit itself happens asynchronously once NOWPayments' webhook fires (API-021, BR-041) — the UI does not credit the balance itself, it only initiates the payment request and then relies on the same polling/refetch pattern to reflect the eventual balance change.
- **Transfer flow**: submits to API-022 `POST /wallet/transfer` (`toEmail`, `amountCents`). Expected error surfaces: `TRANSFERS_DISABLED` (BR-043 — an admin can disable a specific user's ability to send transfers), `CANNOT_TRANSFER_TO_SELF`, `NOT_ENOUGH_BALANCE`, recipient-not-found.

## 29.3 `/history` — Full Rental History

Extended view beyond the dashboard's live table — same underlying data source (API-011), presented as a dedicated page for reviewing past rentals rather than only currently-active ones.

## 29.4 `/profile` — Account Details

- Displays account info from API-003 `GET /auth/me` (`id`, `email`, `balanceCents`, `role`, `rentalLimit`, `referralCode`).
- **API key regeneration**: calls API-005 `POST /auth/api-key/regenerate` — the raw key is shown exactly once at this moment (`10-authentication-authorization.md` §10.9); the UI must be treated as the only place a user can ever retrieve their key in plaintext, since only its hash persists server-side afterward.

## 29.5 `/referrals` — Stub

Not implemented — see `11-ui-ux-screens.md` §11.1 and `03-business-logic.md` §3.9. Referral fields (`referralCode`, `referredById`, the `Referral` table) exist in the data model and are populated at signup, but no earnings-accrual or payout logic runs against them yet, and this screen reflects that by rendering a deferred-status placeholder rather than fabricated data.

## 29.6 Roles Permitted

`ROLE-002` (USER) and `ROLE-003` (ADMIN) per `04-user-roles-permissions.md` — an admin is never restricted from the client dashboard; the two role tiers are additive, not mutually exclusive route sets.

## 29.7 Real-Time Behavior Summary

No WebSocket/SSE push exists anywhere in the client dashboard — every "live" behavior (rental status, balance updates) is achieved by client-side polling on a fixed interval, matching the backend's own polling design rather than the backend pushing state changes to connected clients. This is flagged as a possible future improvement, not a current defect, in `22-performance-scalability.md` §22.9.
