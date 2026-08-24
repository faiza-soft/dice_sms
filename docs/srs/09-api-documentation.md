# 09 — API Documentation

Two API surfaces exist (see `10-authentication-authorization.md` for the full auth model):
- **Session API** — JWT bearer/cookie, used by the frontend and any session-based integration. Base path: backend root (e.g. `http://localhost:3000`).
- **Legacy API** — API-key query-param, sms-activate-compatible, single endpoint with an `action` dispatcher.

All session-API request bodies are validated via a global NestJS `ValidationPipe` with `whitelist: true, forbidNonWhitelisted: true` — any field not declared on the DTO is rejected (400), not silently dropped.

## Auth Endpoints

### API-001 — `POST /auth/signup`
- **Auth**: none
- **Body**: `{ email: string (valid email), password: string (min 8 chars), referralCode?: string }`
- **Success**: `201` — `{ accessToken: string, user: { id, email, role } }`, plus the `odosms_token` httpOnly cookie is set when called through the frontend's `/api/auth/signup` proxy.
- **Errors**: `409 Conflict` (email already registered) · `400 Bad Request` (validation failure)

### API-002 — `POST /auth/login`
- **Auth**: none
- **Body**: `{ email: string, password: string }`
- **Success**: `200` — same shape as API-001.
- **Errors**: `401 Unauthorized` — "Invalid email or password" (used for both unknown email and wrong password, deliberately identical) · `401` — "This account has been suspended" (banned user)

### API-003 — `GET /auth/me`
- **Auth**: Bearer JWT (session)
- **Success**: `200` — `{ id, email, balanceCents, role, rentalLimit, referralCode }`

### API-004 — `POST /auth/refresh`
- **Auth**: Bearer JWT (must still be valid — this is a sliding-expiry re-issue, not a stateless refresh-token flow)
- **Success**: `200` — new `{ accessToken, user }`

### API-005 — `POST /auth/api-key/regenerate`
- **Auth**: Bearer JWT
- **Success**: `200` — `{ apiKey: string }` — **the only time the raw key is ever returned**; only its SHA-256 hash persists.

## Rental Endpoints

### API-010 — `POST /rentals`
- **Auth**: Bearer JWT
- **Body**: `{ serviceCode: string, areaCode?: string, carrier?: string, maxPriceCents?: int > 0 }`
- **Business logic**: BR-020 validation sequence
- **Success**: `201` — `{ id, serviceName, phoneNumber, code: null, status: "WAITING", costCents, expiresAt }`
- **Errors**: `404` "Unknown or inactive service" · `400 MAX_PRICE_EXCEEDED` · `400 NOT_ENOUGH_BALANCE` · `400 TOO_MANY_ACTIVE_RENTALS` · `404` "Service not available from the active provider"

### API-011 — `GET /rentals`
- **Auth**: Bearer JWT
- **Success**: `200` — array of up to 50 rentals (most recent first), each `{ id, serviceName, phoneNumber, code, status, costCents, expiresAt }`. `code` is the most recently received code, or `null`.

### API-012 — `POST /rentals/:id/cancel`
- **Auth**: Bearer JWT
- **Business logic**: BR-012
- **Success**: `201` — `{ success: true }`
- **Errors**: `404` "Rental not found" (wrong owner or nonexistent id) · `400 ACCESS_READY` (rental is not `WAITING`)

## Wallet Endpoints

### API-023 — `GET /wallet`
- **Auth**: Bearer JWT
- **Success**: `200` — `{ balanceCents, transactions: Transaction[] }` (20 most recent)

### API-020 — `POST /wallet/deposit`
- **Auth**: Bearer JWT
- **Body**: `{ amountCents: int, minimum 100 }`
- **Success**: `201` — `{ gatewayPaymentId, payAddress, payAmount, payCurrency }`

### API-021 — `POST /wallet/deposit/webhook`
- **Auth**: none (gateway-to-server call) — authenticated instead by HMAC-SHA512 signature over the raw request body, header `x-nowpayments-sig`
- **Business logic**: BR-041
- **Success**: `201` (no meaningful body — side effect only) or silently no-op for unknown/already-finished/non-finished-status payloads
- **Errors**: `401 Unauthorized` — invalid or missing signature

### API-022 — `POST /wallet/transfer`
- **Auth**: Bearer JWT
- **Body**: `{ toEmail: string (valid email), amountCents: int >= 1 }`
- **Business logic**: BR-042/BR-043
- **Success**: `201` — `{ success: true }`
- **Errors**: `400 TRANSFERS_DISABLED` · `400 CANNOT_TRANSFER_TO_SELF` · `400 NOT_ENOUGH_BALANCE` · `404` "Recipient not found"

## Services Endpoint

### API-030 — `GET /services`
- **Auth**: none (public)
- **Success**: `200` — array of `{ code, name, priceCents, ltrDailyPriceCents, multipleSms, rentMinutes }` for active services only, sorted by name.

## Admin Endpoints

All admin endpoints require `AdminOnly()` — Bearer JWT **and** `role === 'admin'` (RolesGuard). A non-admin session receives `403 Forbidden`; no session receives `401 Unauthorized`.

### API-053 — `GET /admin/overview`
- **Success**: `200` — `{ totalUsers, activeRentals, todaysRevenueCents, primaryProvider: { name, liveBalanceCents, healthStatus } | null }`

### API-055 — `GET /admin/services`
- **Success**: `200` — all services (active and inactive) including `providerMappings` with nested `providerAccount`.

### API-050 — `POST /admin/services`
- **Body**: `{ name, code, basePriceCents: int > 0, rentMinutes?: int, multipleSms?: bool, providerServiceCode: string, providerCostCents: int > 0 }`
- **Business logic**: BR-051 — auto-maps to the currently active provider
- **Success**: `201` — the created `Service` row
- **Errors**: `409 Conflict` — code already in use · `404` — no active provider account configured

### API-051 — `PATCH /admin/services/:id`
- **Body**: `{ basePriceCents?, isActive?, multipleSms? }` (all optional)
- **Success**: `200` — the updated `Service` row

### API-056 — `GET /admin/users`
- **Success**: `200` — up to 200 users (most recent signup first): `{ id, email, balanceCents, rentalLimit, isBanned, createdAt }`

### API-052 — `PATCH /admin/users/:id`
- **Body**: `{ balanceAdjustmentCents?: int (signed), isBanned?: bool, rentalLimit?: int }`
- **Business logic**: BR-050
- **Success**: `200` — the updated `User` row
- **Errors**: `404` — user not found

### API-057 — `GET /admin/providers`
- **Success**: `200` — all provider accounts, ordered by `priority`.

### API-058 — `PATCH /admin/providers/:id`
- **Body**: `{ isActive: boolean }` (required)
- **Success**: `200` — the updated `ProviderAccount` row

### API-054 — `GET /admin/payments`
- **Success**: `200` — up to 200 transactions (most recent first) across all users, each including `{ user: { email } }`.

## Legacy API (sms-activate-compatible)

### API-060 — `GET /stubs/handler_api.php`
- **Auth**: `api_key` query parameter (SHA-256-hashed lookup against `User.apiKeyHash`)
- **Content-Type**: `text/plain` for all actions except `getPrices`, which returns a JSON string under the same header (BR — see `LegacyApiController.getPrices` comment; clients `JSON.parse()` the body regardless of the declared content type).
- **Errors (shared)**: missing/invalid `api_key` → `401 BAD_KEY` · banned user → `401 BANNED`

| `action` value | Extra query params | Response format |
|---|---|---|
| `getBalance` | — | `ACCESS_BALANCE:{dollars}` |
| `getNumber` | `service` (required), `areas`, `carriers`, `max_price` (dollars) | `ACCESS_NUMBER:{rentalId}:{phoneNumber}` on success; else one of `MAX_PRICE_EXCEEDED`, `NO_BALANCE`, `TOO_MANY_ACTIVE_RENTALS`, `BAD_SERVICE`, `NO_NUMBERS` (BR-070) |
| `getStatus` | `id` (required) | `STATUS_OK:{code}` · `STATUS_WAIT_CODE` · `STATUS_CANCEL` (any non-RECEIVED/WAITING status) · `BAD_ID` |
| `setStatus` | `id` (required), `status` (`8`=cancel, `6`=finish) | `ACCESS_CANCEL` · `ACCESS_READY` (BR-071) · `ACCESS_ACTIVATION` · `BAD_STATUS` · `BAD_ID` |
| `getPrices` | — | JSON string: `{ [serviceCode]: "priceInDollars" }` |
| (unrecognized) | — | `BAD_ACTION` |

## System Endpoint

### API-070 — `GET /health`
- **Auth**: none
- **Success**: `200` — `{ status: "ok", service: "backend", time: ISO8601 }`

## Global Behaviors

- **Pagination**: no endpoint currently implements pagination (limit/offset/cursor) — list endpoints use a fixed `take` (20/50/200 depending on endpoint) with no way to fetch beyond that window. **Clarification Required (C-09)**: confirm this is acceptable at current data volume, or specify a pagination requirement (`NFR-009`).
- **Filtering/Sorting**: no query-param-based filtering or sorting exists on any list endpoint; all sorting is fixed server-side (e.g. `createdAt desc`, `name asc`).
- **Rate limiting**: global `ThrottlerModule`, 120 requests/minute/IP, applies to every endpoint including the legacy API. No per-endpoint override exists yet — see `14-security.md`.
- **CORS**: origin allowlist via `CORS_ORIGIN` env var; production boot fails without it set (see `14-security.md`).
