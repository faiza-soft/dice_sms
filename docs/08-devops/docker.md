# Docker Documentation

## Services (`docker-compose.yml`)

| Service | Image / Build | Port(s) | Depends on |
|---|---|---|---|
| `postgres` | `postgres:16-alpine` | `5434:5432` (host:container) | — |
| `rabbitmq` | `rabbitmq:3.13-management-alpine` | `5672` (AMQP), `15672` (management UI) | — |
| `redis` | `redis:7-alpine` | `6380:6379` | — |
| `backend` | `apps/backend/Dockerfile.dev` | `3000:3000` | postgres, rabbitmq, redis (all healthy) |
| `mobile-bff` | `apps/mobile-bff/Dockerfile.dev` | `4001:4001` | backend (started), rabbitmq (healthy) |
| `frontend` | `apps/frontend/Dockerfile.dev` | `3001:3001` | backend |

Host-side ports for Postgres/Redis are deliberately shifted (5434, 6380) to avoid colliding with a native install or another project's containers on the same machine — inter-container traffic still uses the standard ports (`postgres:5432`, `redis:6379`) over the Docker network regardless.

## Health Checks

Postgres, RabbitMQ, and Redis each have a `healthcheck` (`pg_isready`, `rabbitmq-diagnostics ping`, `redis-cli ping`); `backend` and `mobile-bff` use `depends_on: condition: service_healthy` against them, so the app containers wait for real readiness, not just container start.

## Volumes

| Volume | Purpose |
|---|---|
| `postgres_data`, `rabbitmq_data`, `redis_data` | Persisted state across restarts |
| `backend_node_modules`, `mobile_bff_node_modules`, `frontend_node_modules` | Named volumes for `node_modules` — keeps the host bind-mount from shadowing the container's own installed dependencies |

Source code for each app is bind-mounted (`./apps/backend:/app/apps/backend`, etc.) in dev — live-editing on the host is reflected in the running container immediately.

## Dockerfiles

Each app has two: `Dockerfile.dev` (used by `docker-compose.yml`, bind-mounted source, hot-reload) and `Dockerfile` (multi-stage production build, not used by the default `docker compose up`).

### `apps/backend/Dockerfile` (production)

1. **Builder stage:** installs the `@odosms/backend` workspace, runs `prisma generate` and `nest build`.
2. **Runner stage:** production-only `npm install --omit=dev`, copies the built `dist/`, `prisma/`, and the generated Prisma client from the builder.
3. **Startup command:** `npx prisma migrate deploy && node dist/src/main` — migrations run automatically on every container start (safe/no-op if the schema is already current).
4. Installs `openssl` explicitly (Alpine ships without it) — required for Prisma's engine-detection to pick the correct musl-OpenSSL-3.0 binary; without it, Prisma silently falls back to an incompatible build and fails at runtime.

### `apps/frontend/Dockerfile` (production)

1. **Builder stage:** installs the workspace, builds with `NEXT_PUBLIC_API_URL` passed as a **build arg** (not just a runtime env var) — Next.js inlines `NEXT_PUBLIC_*` variables into the client bundle at build time, so this must be known before `next build` runs.
2. **Runner stage:** copies Next.js's `standalone` output (`output: 'standalone'` in `next.config.ts`), which re-creates the monorepo's `apps/frontend` nesting intentionally (via `outputFileTracingRoot`).

### `apps/mobile-bff/Dockerfile` (production)

**Requires confirmation** — not read in this documentation pass; follows the same general workspace-install pattern as the other two apps.

## Common Commands

```bash
docker compose up -d              # start everything, detached
docker compose down                # stop and remove containers (volumes persist)
docker compose logs -f backend     # tail one service's logs
docker compose restart frontend    # restart one service
docker compose build               # rebuild images (needed after a Dockerfile/dependency change)
docker compose exec backend sh     # shell into a running container
```
