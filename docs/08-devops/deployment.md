# Deployment Documentation

## Current Status

**The platform is not yet deployed to a production domain.** All verification to date has happened in a local Docker Compose environment. This document describes what the codebase is built to support, not a confirmed live deployment.

## What the Code Supports

- **Containerized deployment** — production `Dockerfile`s exist for all three apps (see [`docker.md`](docker.md)), suitable for any container host (a plain Docker host, Coolify, a Kubernetes cluster, etc.).
- **`docker-compose.prod.yml`** — a production stack (Redis + RabbitMQ + the three apps) built from the real `Dockerfile`s. It is **not** the dev `docker-compose.yml`: no source bind-mounts, no `nest start --watch` / `next dev`, non-root containers, infra services not published to the host. **No Postgres service runs in this compose file (as of 2026-09-22)** — like local dev, production connects to one shared external Postgres server via `DATABASE_URL`, required via `${DATABASE_URL:?DATABASE_URL must be set …}` (compose refuses to start if it's unset). `CORS_ORIGIN`, `ADMIN_EMAILS`, and `NEXT_PUBLIC_API_URL` are likewise required via `${VAR:?…}`; the four secrets (`REDIS`, `RABBITMQ`, `JWT`, `CREDENTIALS_ENCRYPTION_KEY` — referenced in the compose file as `$SERVICE_PASSWORD_64_REDIS`/`_RABBITMQ`/`_JWT`/`_ENCRYPTIONKEY`) are written as Coolify's `$SERVICE_PASSWORD_64_<NAME>` magic-variable convention, so **on Coolify they're auto-generated** — nothing to type in for those four. Copy `.env.prod.example` → `.env` (setting at least `DATABASE_URL` to the shared server's production database, `CORS_ORIGIN`, `ADMIN_EMAILS`, and `NEXT_PUBLIC_API_URL`) or set the vars in the platform's env UI, then run `docker compose -f docker-compose.prod.yml up -d --build`.
  - ⚠️ **Do not deploy the plain `docker-compose.yml` to production** — it runs watch-mode dev servers (memory-heavy, crash-prone on a small host) and carries hard-coded dev secrets.
- **Database migrations** — `npx prisma migrate deploy` (not `migrate dev`) is baked into the backend's production container startup command, applying pending migrations automatically and safely (no-op if already current) on every boot.

## Deployment Checklist (derived from the codebase's own guardrails)

1. **Secrets** — every dev-default value (`JWT_SECRET`, `CREDENTIALS_ENCRYPTION_KEY`, DB password, `MERCHANT_GATEWAY_*`, `GOOGLE_CLIENT_ID`) must be replaced with real, rotated production values, sourced from a real secret manager, not committed anywhere. The backend **refuses to boot** in `NODE_ENV=production` if `CORS_ORIGIN` is unset, or if `JWT_SECRET` is left at its known dev-default — these are hard-coded safety checks in `main.ts`/`auth.ts`, not just documentation reminders.
2. **Database** — no local Postgres is provisioned by either compose file (as of 2026-09-22); `DATABASE_URL` must point at the shared external Postgres server's production database (`dicesms`), reachable only from the application's own network (not publicly exposed) — `docker-compose.prod.yml` refuses to start without it set; schedule `scripts/backup-db.sh` and copy its output offsite (see [`backup-recovery.md`](backup-recovery.md) — the script exists and is tested, but nothing runs it automatically yet, and the script itself still assumes a local `postgres` compose service, see that doc); take a backup immediately before the first `migrate deploy` run against real data.
3. **Domain &amp; TLS** — a reverse proxy terminating TLS in front of both the frontend (port 3001) and backend (port 3000) containers; `NEXT_PUBLIC_API_URL` (browser-facing) and `CORE_API_URL` (server-to-server) must resolve correctly for the chosen topology — these are deliberately different values.
4. **Merchant gateway** (crypto deposits) — the gateway's webhook must be configured to hit a real, internet-reachable HTTPS URL (never `localhost`/an ngrok tunnel) for deposit confirmations to arrive; `MERCHANT_GATEWAY_WEBHOOK_SECRET` must match what's configured on the gateway's own side.
5. **Real email** — `POSTMARK_SERVER_TOKEN`/`POSTMARK_FROM_EMAIL` (a real Postmark account with a verified Sender Signature/domain) or the `RESEND_API_KEY`/`RESEND_FROM_EMAIL` pair (a real Resend account with a verified sending domain) — without one of these, password reset and email verification silently fall back to a server-log line.
6. **At least one real wholesale SMS provider active** — `mock` is safe for dev but obviously can't fulfil real rentals; configure real credentials for `sms-man`/`tellabot`/`getatext` via the admin Providers page and confirm with the "Verify" health check before flipping it Active.
7. **Smoke test after deploy** — signup → login → rent a number against a real (or seeded) service → confirm `RECEIVED` and a balance debit; confirm a deposit request returns a real pay address; confirm `/admin` is reachable only by an `ADMIN_EMAILS`/`role: admin` account.

## Environment-Specific Configuration

`NEXT_PUBLIC_API_URL` and `CORE_API_URL` are intentionally different — the former must be reachable from a user's **browser** (a public domain), the latter is used **server-side only** (can be an internal Docker-network hostname or a private URL). Getting these swapped is a common misconfiguration to check first if the deployed frontend can't reach its backend.

## Rollback

**Not automated.** No blue/green or automated rollback mechanism was found. A rollback in practice means redeploying the previous container image tag and, if a migration needs reversing, restoring the pre-migration database backup (see [`backup-recovery.md`](backup-recovery.md)) — there is no down-migration tooling.

## Not Found in Repository

- Infrastructure-as-code (Terraform, Pulumi, CloudFormation, etc.)
- A specific hosting platform's config file
- A production `.env` or secret-manager integration (correctly excluded — see [`environment.md`](environment.md))
