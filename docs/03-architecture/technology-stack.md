# Technology Stack

Versions below are read directly from each app's `package.json` (`^`-pinned ranges as declared in the repo, not necessarily the exact resolved version).

## Backend (`apps/backend`)

| Layer | Technology | Version | Purpose |
|---|---|---|---|
| Framework | NestJS | `^11.0.1` | Core application framework |
| Language | TypeScript | `^5.7.3` | |
| ORM | Prisma / `@prisma/client` | `^5.22.0` | Schema, migrations, type-safe queries |
| Database | PostgreSQL | (via `DATABASE_URL`) | Primary datastore |
| Auth | `@nestjs/jwt`, `passport`, `passport-jwt` | `^11.0.2` / `^0.7.0` / `^4.0.1` | JWT session auth |
| Password hashing | `argon2` | `^0.41.1` | |
| 2FA | `otplib` | `^13.5.0` | TOTP generation/verification |
| OAuth | `google-auth-library` | `^10.9.1` | Google Sign-In ID token verification |
| Validation | `class-validator`, `class-transformer` | `^0.14.1` / `^0.5.1` | DTO validation pipeline |
| Rate limiting | `@nestjs/throttler` | `^6.5.0` | Global request throttling |
| Security headers | `helmet` | `^8.0.0` | |
| Messaging | `amqplib`, `amqp-connection-manager` | `^0.10.4` / `^4.1.14` | RabbitMQ domain events |
| Queue | `bullmq`, `@nestjs/bullmq`, `ioredis` | `^5.28.0` / `^11.0.5` / `^5.4.1` | Scheduled/delayed jobs (polling, deposit expiry) |
| Scheduling | `@nestjs/schedule` | `^12.0.1` | Cron |
| Email | `nodemailer` | `^9.0.5` | Gmail SMTP transactional email |
| HTTP client | `axios` | `^1.7.7` | Provider &amp; payment-gateway API calls |
| API docs | `@nestjs/swagger` | `^11.4.7` | Auto-generated OpenAPI at `/docs` |
| Testing | `jest`, `ts-jest`, `supertest` | `^30.0.0` / `^29.2.5` / `^7.0.0` | Configured; 4 spec files exist today |

## Frontend (`apps/frontend`)

| Layer | Technology | Version | Purpose |
|---|---|---|---|
| Framework | Next.js | `16.3.1` | App Router, Server + Client Components |
| UI library | React | `19.2.8` | |
| Language | TypeScript | (shared root config) | |
| Styling | Tailwind CSS | (via `globals.css`, v4 syntax) | |
| State | `zustand` | `^5.0.15` | `walletStore`, `rentalsStore` (shared polling) |
| Auth (edge) | `jose` | `^5.9.6` | Edge-compatible JWT verification in `proxy.ts` |
| Rich text | `@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/extension-link`, `@tiptap/pm` | `^3.30.5` | Admin blog editor |
| Sanitization | `isomorphic-dompurify` | `^3.19.0` | Sanitizing rendered blog HTML |
| QR codes | `qrcode` | `^1.5.4` | Client-generated 2FA setup QR |
| Toasts | `sonner` | `^2.0.8` | |
| Testing | **Not found in repository** | — | No frontend test files exist |

## Mobile BFF (`apps/mobile-bff`)

| Layer | Technology | Version | Purpose |
|---|---|---|---|
| Framework | Express | `^4.21.1` | |
| Push | `firebase-admin` | `^12.7.0` | FCM delivery |
| Messaging | `amqplib` | `^0.10.4` | Consumes `sms.received` from RabbitMQ |
| Auth | `jsonwebtoken` | `^9.0.2` | Verifies the same JWT the backend/frontend issue |
| Security | `helmet`, `cors`, `express-rate-limit` | `^8.0.0` / `^2.8.5` / `^7.4.1` | |
| Logging | `pino`, `pino-http` | `^9.5.0` / `^10.3.0` | Structured logs |
| Testing | **Not found in repository** | — | No test files exist |

## Infrastructure

| Layer | Technology | Purpose |
|---|---|---|
| Containerization | Docker + Docker Compose | Every service isolated; `docker-compose.yml` for local dev |
| Message broker | RabbitMQ | Domain events |
| Cache / queue backend | Redis | BullMQ job storage |
| Database | PostgreSQL 16 (`postgres:16-alpine` in `docker-compose.yml`) | |
| API documentation | Swagger/OpenAPI (`@nestjs/swagger`) | Auto-generated at `/docs` on the backend |
| CI/CD | **Not implemented** | No `.github/workflows` or equivalent exists |
