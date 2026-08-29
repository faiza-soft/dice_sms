# Local Development Setup

## Prerequisites

- Docker + Docker Compose (the supported/documented path — all three apps plus Postgres/RabbitMQ/Redis run in containers)
- Node.js (for running scripts outside Docker if needed) — no exact version pinned in the repo beyond the Docker images' `node:20-alpine`
- `git`

No local PostgreSQL/RabbitMQ/Redis installation is required — Docker Compose provides all three.

## Setup

```bash
# 1. Clone
git clone <repository-url>
cd odosms

# 2. Configure environment
cp .env.example .env
# edit .env — see docs/08-devops/environment.md for what each variable does

# 3. Start everything
docker compose up -d
# or: npm run docker:up

# 4. First run only — create tables and seed reference data
docker compose exec backend npx prisma migrate dev --name init
docker compose exec backend npm run db:seed
```

## What Gets Seeded

`apps/backend/prisma/seed.ts` creates a `mock` provider account (matching `MockProviderAdapter`) and six reference services (Craigslist, WhatsApp, Telegram, Facebook, PayPal, Google) mapped to it, plus a structural (inactive, no real credentials) `tellabot` provider row. This is enough to exercise the full rent → poll → receive flow locally without any real provider account.

## Running Things Individually

| Command | Effect |
|---|---|
| `docker compose up -d` | Start everything (Postgres, RabbitMQ, Redis, backend, frontend, mobile-bff) |
| `docker compose logs -f <service>` | Tail logs for one service |
| `docker compose exec backend npm run start:dev` | (Already the container's default command — `Dockerfile.dev` runs `nest start --watch`) |
| `docker compose exec backend npm run db:studio` | Prisma Studio — a GUI over the database |
| `docker compose exec backend npm test` | Run the backend Jest suite |
| `docker compose restart backend` | Restart after a dependency change or to pick up an env var edit |

## Access Points

| Service | URL |
|---|---|
| Frontend (public site / dashboard / admin) | http://localhost:3001 |
| Backend API | http://localhost:3000 |
| Backend Swagger docs | http://localhost:3000/docs |
| Backend health check | http://localhost:3000/health |
| Mobile BFF | http://localhost:4001 |
| RabbitMQ management UI | http://localhost:15672 (`guest`/`guest`) |
| Postgres (host-mapped) | `localhost:5434` (mapped off the default 5432 to avoid clashing with a native install) |
| Redis (host-mapped) | `localhost:6380` |

## Running Tests

```bash
docker compose exec backend npm test        # unit tests (4 spec files today)
docker compose exec backend npm run test:cov  # with coverage
docker compose exec backend npm run test:e2e  # configured, but no e2e spec files exist yet
```
No test command exists for the frontend or mobile-bff — **Not found in repository** (no test files, no test script in either `package.json`).

## Common Gotchas

- **Turbopack cold-compile latency:** the frontend dev server can take 30–60 seconds to compile a route on its first hit after a restart — this is expected, not a hang.
- **`.next` cache corruption:** if the dev server behaves erratically after many hot-reloads, `docker compose exec frontend rm -rf .next && docker compose restart frontend` resolves it.
- **musl/glibc Prisma engine mismatch:** the Prisma schema's `binaryTargets` explicitly includes `linux-musl-openssl-3.0.x` for this reason — don't remove it, the Alpine-based dev container needs it.
