# System Architecture

## Overview

Three deployable applications, one shared PostgreSQL database, coordinated through RabbitMQ (domain events) and Redis/BullMQ (scheduled work).

```mermaid
flowchart TB
    Browser["Browser"] -->|HTTPS| Frontend["Next.js frontend<br/>(apps/frontend, port 3001)<br/>public site + client dashboard + admin dashboard"]
    Frontend -->|REST, server-side| Backend["NestJS backend<br/>(apps/backend, port 3000)"]
    MobileApp["Future mobile app<br/>(not yet built)"] -.->|planned| BFF["Express mobile-bff<br/>(apps/mobile-bff, port 4001)"]
    BFF --> Backend
    Backend --> DB[("PostgreSQL")]
    Backend --> MQ["RabbitMQ<br/>domain events (sms.received)"]
    Backend --> Redis[("Redis / BullMQ<br/>3s rental polling, deposit-expiry cron")]
    MQ --> BFF
    BFF --> FCM["Firebase Cloud Messaging"]
    Backend --> Provider["Wholesale SMS providers<br/>(mock / sms-man / tellabot)"]
    Backend --> NOWPayments["NOWPayments<br/>(crypto deposits)"]
    Backend --> Gmail["Gmail SMTP<br/>(transactional email)"]
```

## Applications

| App | Path | Stack | Role |
|---|---|---|---|
| Backend | `apps/backend` | NestJS + Prisma | All business logic, REST API, legacy sms-activate-compatible API |
| Frontend | `apps/frontend` | Next.js 16 (single app) | Public site + client dashboard + admin dashboard, split by role-based route groups (`(public)`, `(client)`, `(admin)`) |
| Mobile BFF | `apps/mobile-bff` | Express.js | Backend-for-frontend for a future mobile app — push pipeline built, no client app exists yet |

## Data &amp; Messaging Layer

- **Database:** PostgreSQL, accessed only through Prisma (no raw SQL string concatenation anywhere in the codebase).
- **Domain events:** RabbitMQ topic exchange `odosms.events` — currently publishes one event, `sms.received`, consumed by the mobile-bff's push pipeline.
- **Scheduled/delayed work:** Redis + BullMQ — the 3-second rental-status poller and the pending-deposit-expiry cron.
- **Cache:** No separate caching layer beyond Redis's use for BullMQ — **Not implemented** as a general-purpose read cache.

## External Services

| Service | Purpose | Integration point |
|---|---|---|
| A wholesale SMS provider (SMS-Man live, or a mock in dev) | Sourcing rentable numbers | `apps/backend/src/provider/adapters/*` |
| NOWPayments | Crypto deposit processing | `apps/backend/src/wallet/gateways/nowpayments.gateway.ts` |
| Google OAuth | Social login | `apps/backend/src/auth/auth.service.ts` (`loginWithGoogle`) |
| Gmail SMTP (via `nodemailer`) | Password reset / verification email | `apps/backend/src/mail/mail.service.ts` — falls back to logging if unconfigured |
| Firebase Cloud Messaging | Mobile push delivery | `apps/mobile-bff/src/services/firebase.ts` — built, unused (no client registers a device yet) |

## Request Lifecycle (Backend)

```
Client → Helmet + CORS allowlist → global ValidationPipe (whitelist/transform)
       → Route guard (JwtAuthGuard / ApiKeyGuard / none for public routes)
       → RolesGuard (if @Roles(...) present) → Controller → Service → Prisma → PostgreSQL
       → Response DTO (hand-shaped, never a raw Prisma row with sensitive fields)
```

## Authentication Boundary

Two independent, non-interchangeable authentication surfaces:

1. **Session (JWT, httpOnly cookie)** — the dashboard's own API, verified independently by the frontend's edge middleware (`proxy.ts`, for UX redirects only) and the backend's `JwtStrategy` (the real security boundary, with a live database check).
2. **API key** — the legacy sms-activate-compatible surface only, via `ApiKeyGuard`. Never accepted on JWT-guarded routes and vice versa.

See [`backend-architecture.md`](backend-architecture.md) and [`../07-security/security.md`](../07-security/security.md) for detail.
