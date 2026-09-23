# Backend Architecture

`apps/backend` — NestJS, modular monolith (one deployable, organized into feature modules — not microservices).

## Module Inventory

| Module | Files | Purpose |
|---|---|---|
| `admin` | 44 | 14 controller/service pairs — the entire admin console API |
| `auth` | 21 | Signup/login/2FA/Google OAuth/sessions, guards, decorators |
| `wallet` | 10 | Deposit, transfer, transaction ledger, NOWPayments gateway |
| `provider` | 7 | `ProviderAdapter` interface, 3 adapters, router service |
| `rentals` | 6 | Rental creation/cancel/history, the polling processor |
| `common` | 4 | Shared DTO (`ListQueryDto`), CSV helper, an email-normalization decorator |
| `services`, `pages`, `features`, `faq`, `blog`, `banner` | 3 each | Public read-only surfaces mirroring their admin CMS counterpart |
| `prisma`, `mail`, `legacy-api`, `events` | 2 each | Infrastructure/integration modules |
| `suggestions` | 4 | Public "suggest a service" submission |
| `queue` | 1 | BullMQ module registration |
| `webhooks`, `push-devices` | 0 | **Empty — not implemented.** Directories exist, not registered in `app.module.ts` |

## Request Lifecycle

```
Client
  → Helmet (security headers)
  → CORS allowlist check (boot-time-resolved from CORS_ORIGIN)
  → Global ValidationPipe (whitelist: true, forbidNonWhitelisted: true, transform: true)
  → Guard: JwtAuthGuard (session routes) | ApiKeyGuard (legacy API) | none (public routes)
  → RolesGuard (only if @Roles(...) is present — admin/staff modules)
  → Controller (thin — parameter extraction, delegates to a Service)
  → Service (business logic, Prisma calls, possibly a $transaction)
  → Response (hand-shaped DTO/object — Prisma's own row is never returned as-is)
```

## Guards &amp; Decorators

| Name | Type | Purpose |
|---|---|---|
| `JwtAuthGuard` | Guard | Requires a valid session JWT; delegates to Passport's `jwt` strategy |
| `ApiKeyGuard` | Guard | Requires a valid `?api_key=`; used only by `LegacyApiController` |
| `RolesGuard` | Guard | Requires the session's role to be in the route's `@Roles(...)` metadata |
| `AdminOnly()` | Composite decorator | `JwtAuthGuard` + `RolesGuard` + `@Roles('admin')` |
| `StaffOrAdmin()` | Composite decorator | Same guards, `@Roles('staff', 'admin')` |
| `@CurrentUser()` | Param decorator | Injects the JWT payload (`sub`, `email`, `role`, `tokenVersion`) |
| `@CurrentApiUser()` | Param decorator | Injects the full `User` row loaded by `ApiKeyGuard` |

## DTOs &amp; Validation

29 DTO files under `src/**/dto/`, each using `class-validator` decorators. The global `ValidationPipe` rejects any request body field not declared on the target DTO (`forbidNonWhitelisted: true`) — an unrecognized field is a `400`, never silently dropped or coerced.

## Background Processing

| Name | Trigger | Purpose |
|---|---|---|
| `RentalPollingProcessor` | Every 3 seconds (BullMQ, per active rental) | Polls the assigned provider for a code; on success debits balance, credits referral commission, publishes `sms.received` |
| `PendingDepositExpiryCron` | Scheduled (`@nestjs/schedule`) | Expires stale pending crypto deposits |

## Provider Abstraction

```
interface ProviderAdapter { getNumber(), getStatus(), cancel(), getPrices() }
```

Three implementations exist: `MockProviderAdapter` (dev/test, no real API calls), `SmsManAdapter` (primary, real API), `TellabotAdapter` (secondary, has its own unit test). `ProviderRouterService` selects an adapter from active `ProviderAccount` rows ordered by `priority` — this is the layer a new provider (e.g. one of the ones only mentioned in older planning docs, not coded) would be added behind, without touching rental/wallet business logic.

`ProviderAdapter` also carries optional capability flags rather than hard-coding per-provider behavior into the router/service layer — e.g. `supportsLongTerm?: boolean` (default `true` when unset, so adapters written before the flag existed keep their prior behavior). `RentalsService.reserveNumber()` skips a candidate provider when `dto.isLtr && candidate.adapter.supportsLongTerm === false`; the Durian RCS adapter (`apps/backend/src/provider/adapters/durianrcs.adapter.ts`) sets `supportsLongTerm = false`, since Durian's own numbers auto-release 5 minutes after issuance and can't stay assigned to one customer across days. See `docs/ARCHITECTURE_DECISIONS.md` ADR-004.

## Legacy API Layer

`LegacyApiController` (`GET /stubs/handler_api.php`) is a thin translation layer — it owns no business logic of its own, only maps sms-activate-style `action=` query parameters onto `RentalsService`/`ServicesService` calls and formats their result as the expected plain-text response. See [`../02-business/features.md#legacy-api`](../02-business/features.md#legacy-api-sms-activatedaisysms-compatible) for the full action list.

## Events

One RabbitMQ topic exchange (`odosms.events`), one published routing key today: `sms.received` (consumed by the outbound webhook delivery pipeline). `EventsService` degrades gracefully — if RabbitMQ is unreachable at boot, events are logged and dropped rather than crashing the app.

## Error Handling

NestJS's built-in exception filters translate thrown exceptions (`BadRequestException`, `UnauthorizedException`, `ForbiddenException`, `NotFoundException`, etc.) into their corresponding HTTP status + a structured JSON body. The legacy API layer additionally maps internal error messages onto sms-activate-style string codes (`mapRentalError` in `LegacyApiController`) so external scripts never see a raw exception message.
