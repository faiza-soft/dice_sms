# 13 — Backend Technical Documentation

## 13.1 Stack

| Layer | Choice | Version (from `apps/backend/package.json`) |
|---|---|---|
| Framework | NestJS | `^11.0.1` |
| Language | TypeScript | `^5.x` |
| ORM | Prisma | via `@prisma/client` |
| Database | PostgreSQL | (see `07-database-design.md`) |
| Auth | Passport (`passport-jwt`) + `argon2` | `^11.0.5` / `passport` |
| Job queue | BullMQ (`@nestjs/bullmq`) + `ioredis` | `^11.0.5` |
| Event bus | RabbitMQ via `amqp-connection-manager` + `amqplib` | — |
| Validation | `class-validator` / `class-transformer` | — |
| Rate limiting | `@nestjs/throttler` | `^6.5.0` |
| Security headers | `helmet` | — |
| API docs | `@nestjs/swagger` | `^11.4.7` |
| Testing | Jest, `ts-jest`, `@nestjs/testing`, `supertest` | — |

## 13.2 Module Structure (`apps/backend/src/`)

| Module directory | Responsibility |
|---|---|
| `auth/` | Signup, login, JWT issuance/refresh, API key generation, `JwtAuthGuard`, `RolesGuard`, `ApiKeyGuard`, `AdminOnly()` decorator |
| `rentals/` | Rental creation/cancellation, `RentalPollingProcessor` (BullMQ) |
| `wallet/` | Balance, deposit (NOWPayments), transfer, transaction ledger |
| `services/` | Public service-catalog read endpoint |
| `admin/` | All `/admin/*` controllers/services (overview, users, services, providers, payments) plus `AdminAuditService` |
| `provider/` | `ProviderAdapter` interface, `SmsManAdapter`, `MockProviderAdapter`, `ProviderRouterService` |
| `events/` | RabbitMQ connection lifecycle and domain-event publishing (`sms.received`) |
| `queue/` | BullMQ module registration shared by `rentals`' polling processor |
| `legacy-api/` | sms-activate-compatible `/stubs/handler_api.php` dispatcher |
| `push-devices/` | `PushDevice` registration endpoint (data-model only — actual push send not implemented, `24-notification-system.md`) |
| `webhooks/` | `Webhook` entity CRUD scaffold (table exists, unused feature — DB-010) |
| `prisma/` | `PrismaService` (extends `PrismaClient`, provides `onModuleInit`/`onModuleDestroy` lifecycle hooks) |
| `common/` | Shared decorators/filters directories — currently empty scaffolding, no custom decorator or exception filter has been added yet (`25-error-handling.md` §25.1) |

Each feature module follows the same internal shape: `*.module.ts`, `*.controller.ts`, `*.service.ts`, and a `dto/` subfolder for `class-validator`-annotated request bodies.

## 13.3 Layering Convention

`Controller → Service → Prisma` — controllers contain no business logic (they map HTTP concerns: guards, DTO binding, status codes), services contain all business rules and are the only layer that calls Prisma directly. This is why the unit tests in `15-testing.md` instantiate services directly with manually-mocked Prisma/dependency objects rather than needing a full HTTP test harness.

## 13.4 Dependency Injection & Provider Abstraction

NestJS's DI container is used conventionally throughout, with one deliberate abstraction layer: `ProviderRouterService` is injected wherever a service needs to talk to "the active SMS provider," and it internally resolves to a concrete `ProviderAdapter` implementation based on `ProviderAccount` data — no other part of the codebase imports a concrete adapter class directly (`23-third-party-integration.md` §23.2).

## 13.5 Configuration

`@nestjs/config`'s `ConfigModule` loads environment variables globally (`isGlobal: true`); no separate config-per-environment file mechanism exists beyond `.env` — see `19-environment-configuration.md` for the full variable inventory.

## 13.6 Build & Run

- Dev: `nestjs/cli`'s `nest start --watch` inside the `backend` Docker service (`Dockerfile.dev`), hot-reloading on file change.
- Compiled output: standard Nest `tsc` build to `dist/`.
- Database schema changes: Prisma migrations (`prisma migrate dev` in development, `prisma migrate deploy` in production — `17-deployment.md`).

## 13.7 Testing

Jest with `ts-jest`, manual mock objects (not `@nestjs/testing`'s `TestingModule`) for the two spec suites currently written (`WalletService`, `RentalsService`) — see `15-testing.md` for the full test inventory and rationale for this pattern.

## 13.8 Known Structural Gaps (cross-referenced, not repeated in full here)

- No custom global exception filter (`25-error-handling.md` §25.1).
- No structured/centralized logging (`20-logging-monitoring.md` §20.1–20.2).
- No pagination on any list endpoint (`09-api-documentation.md` "Global Behaviors", C-09).
