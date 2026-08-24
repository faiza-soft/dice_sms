# 06 — System Architecture / System Design

## 6.1 Component Overview

```
                    ┌─────────────────────────────────────────┐
                    │   apps/frontend (Next.js)                 │
                    │   (public) + (client) + (admin) route     │
                    │   groups, one app, role-based access       │
                    └───────────────────┬─────────────────────┘
                                         │  REST (fetch, via /api/* proxy routes
                                         │  for authenticated calls; direct fetch
                                         │  for public data e.g. GET /services)
                    ┌────────────────────▼─────────────────────┐
                    │   apps/backend (NestJS)                    │
                    │   AuthModule / RentalsModule / WalletModule │
                    │   ServicesModule / AdminModule /            │
                    │   ProviderModule / EventsModule /           │
                    │   QueueModule / LegacyApiModule              │
                    └──────┬───────────────────────┬─────────────┘
                           │                        │
              ┌────────────▼───────────┐  ┌─────────▼──────────────┐
              │ RabbitMQ (odosms.events)│  │ Redis + BullMQ           │
              │ topic exchange:          │  │ rental-polling queue,    │
              │ sms.received              │  │ delayed/repeating jobs   │
              └────────────┬───────────┘  └─────────────────────────┘
                           │
              ┌────────────▼───────────┐
              │ apps/mobile-bff (Express)│  (Phase 2 — push-devices backend
              │ push consumer scaffold    │   endpoint not yet built)
              └───────────────────────────┘

                    ┌───────────────────────────┐
                    │ PostgreSQL (via Prisma)     │  ← system of record
                    └───────────────────────────┘

                    ┌───────────────────────────┐
                    │ Provider Abstraction Layer   │
                    │ ProviderAdapter interface     │
                    │  → SmsManAdapter (live)        │
                    │  → MockProviderAdapter (dev)   │
                    └───────────────────────────┘
```

## 6.2 Application Components

| Component | Technology | Responsibility |
|---|---|---|
| Frontend | Next.js (App Router), one deployable | Public website, client dashboard, admin dashboard — split by Next.js route groups, not separate apps (ADR-002) |
| Backend | NestJS (TypeScript) | All business logic, session-based REST API, legacy sms-activate-compatible API |
| Mobile BFF | Express.js | Backend-for-frontend scaffold for a future mobile app; not yet functionally complete |
| Database | PostgreSQL, accessed via Prisma ORM | System of record for all entities (see `07-database-design.md`) |
| Message Broker | RabbitMQ | Domain event publishing (`sms.received`) for cross-service/async consumers |
| Job Queue / Cache | Redis + BullMQ | Delayed/scheduled jobs — specifically the rental-status polling loop |
| Reverse proxy (planned) | Not yet provisioned | See `17-deployment.md` |

## 6.3 Why a Modular Monolith, Not Microservices

The backend is one NestJS deployable with clearly separated modules (Auth, Rentals, Wallet, Services, Admin, Provider, Events, Queue, LegacyApi), each with its own controller/service/DTO layer. A distributed microservices architecture was deliberately not adopted at this project's current scale — see ADR-002 in `docs/ARCHITECTURE_DECISIONS.md` for the equivalent reasoning applied to the frontend (one app, not three), which reflects the same underlying principle: match architectural complexity to actual team size and scale, not hypothetical future scale.

## 6.4 Why RabbitMQ Exists Alongside Redis/BullMQ

Two different problems, two different tools, both actually in use:
- **RabbitMQ** — domain-event pub/sub between the backend and other consumers (currently: the mobile-BFF's push-notification consumer). Verified working (`EventsService`, connects and publishes on startup — see backend boot logs).
- **Redis + BullMQ** — time-based/delayed job scheduling, specifically the rental-polling loop (`RentalPollingProcessor`), which repeatedly re-enqueues itself with a 3-second delay until a rental resolves.

## 6.5 Provider Abstraction Layer

`ProviderAdapter` (interface: `getBalanceCents`, `getNumber`, `getStatus`, `cancel`) is implemented by `SmsManAdapter` (production path) and `MockProviderAdapter` (cost-free local development). `ProviderRouterService` selects the active adapter based on `PROVIDER_MODE`. See ADR-001 and ADR-003 for why this exists as a hard architectural requirement rather than an optional abstraction, and Clarification C-02 in `03-business-logic.md` for the current single-provider-only limitation.

## 6.6 Authentication Flow at the Architecture Level

The backend issues a JWT (7-day expiry, containing `sub`, `email`, `role`) signed with `JWT_SECRET`. The frontend stores it as an httpOnly cookie and independently verifies it (via the `jose` library) in `proxy.ts` using the **same** `JWT_SECRET` — no network round-trip is required for the frontend's own redirect logic, but every actual data-bearing request is still re-authorized by the backend. Full detail in `10-authentication-authorization.md`.

## 6.7 External Dependencies

| Dependency | Purpose | Integration point |
|---|---|---|
| SMS-Man (or configured provider) | Wholesale phone number supply | `SmsManAdapter` |
| NOWPayments (or configured gateway) | Crypto deposit processing | `NowPaymentsGateway`, webhook at `API-021` |
| Firebase Cloud Messaging | Mobile push (Phase 2, not connected end-to-end) | `apps/mobile-bff` |

Full integration detail in `23-third-party-integration.md`.

## 6.8 Deployment Topology (Current: Local Docker Only)

All six services (`backend`, `frontend`, `mobile-bff`, `postgres`, `redis`, `rabbitmq`) run as Docker Compose services on one host, verified end-to-end. No staging or production topology exists yet — see `17-deployment.md`.
