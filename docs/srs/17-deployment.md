# 17 — Deployment Documentation

## 17.1 Current State (Honest Baseline)

**Only local Docker Compose development exists.** No staging or production infrastructure has been provisioned (`18-cicd.md` §18.2). Every deploy so far has been `docker compose up -d` on a developer's own machine.

## 17.2 Container Images

| Service | Dockerfile | Notes |
|---|---|---|
| `backend` | `apps/backend/Dockerfile.dev` | **Development-only image** — mounts live source for hot reload (`npm run start:dev`), includes dev dependencies. **No production Dockerfile exists yet.** |
| `frontend` | `apps/frontend/Dockerfile.dev` | Same pattern — dev-mode hot reload, not a production build. |
| `mobile-bff` | `apps/mobile-bff/Dockerfile.dev` | Same pattern. |

**This is a concrete, named gap**: a production deploy cannot simply reuse these images. Each needs a production variant — multi-stage build, `npm run build` + `npm run start` (backend/frontend) instead of the watch-mode dev command, no bind-mounted source, no dev dependencies in the final image. **Action Required** before any real deploy — tracked in `30-production-readiness-checklist.md`.

## 17.3 Infrastructure Dependencies

Every deployment target (staging or production) needs, at minimum:
- PostgreSQL 16 (matching `docker-compose.yml`'s image) — see `07-database-design.md`, `21-backup-recovery.md`.
- RabbitMQ 3.13 (management plugin optional in production, useful for ops visibility).
- Redis 7.
- A public HTTPS endpoint for the backend (required for the NOWPayments webhook, `19-environment-configuration.md` `NOWPAYMENTS_IPN_URL` — `localhost` cannot receive that callback).
- A public HTTPS endpoint for the frontend.

**Clarification Required (C-25)**: no hosting provider/platform has been chosen yet (managed container platform, VPS + Docker Compose, Kubernetes, etc.) — this document describes what any target must provide, not a specific provider's setup steps, since none has been decided.

## 17.4 Deployment Sequence (Target)

1. Build production images (once §17.2's gap is closed) tagged with the release version.
2. Take a pre-deploy database backup (`21-backup-recovery.md`) — non-negotiable before running migrations against real data.
3. Run `prisma migrate deploy` (not `migrate dev`) against the target database — the non-interactive, automation-safe variant (`18-cicd.md` §18.3, §18.6).
4. Deploy the new images.
5. Run the smoke test (`30-production-readiness-checklist.md`).

## 17.5 Zero-Downtime Considerations

Not yet designed or tested. **Clarification Required (C-26)**: confirm whether zero-downtime deploys are a launch requirement, or a brief deploy window is acceptable at current scale — this determines whether the target infrastructure needs rolling/blue-green deploy support or a single-instance restart is sufficient.

## 17.6 Domain & TLS

Not yet provisioned — no production domain or TLS certificate exists for either the backend or frontend at the time of this document. This blocks `NOWPAYMENTS_IPN_URL` from being real (§17.3) and is listed as a blocking item in `30-production-readiness-checklist.md`.

## 17.7 Rollback

See `18-cicd.md` §18.5 — application rollback (redeploy previous tagged image) and migration rollback strategy are documented there rather than duplicated here.

## 17.8 Action Items Before Production

1. Write production-mode Dockerfiles for `backend`, `frontend`, `mobile-bff` (§17.2).
2. Choose and provision a hosting target (§17.3, C-25).
3. Acquire a production domain and TLS certificate (§17.6).
4. Decide the zero-downtime requirement (§17.5, C-26).
5. Execute the deployment sequence (§17.4) for the first time against staging before attempting production.
