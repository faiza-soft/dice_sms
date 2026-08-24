# odoSMS

SMS/OTP virtual number rental platform — reseller marketplace on top of wholesale SMS providers (SMS-Man primary, 5sim secondary, GrizzlySMS niche fallback).

## Apps

| App | Tech | Purpose |
|---|---|---|
| `apps/backend` | NestJS + PostgreSQL + Prisma | Core API — auth, rentals, wallet, provider abstraction |
| `apps/frontend` | Next.js (single app) | **Public website + client dashboard + admin dashboard — one codebase, role-based route access.** See [`docs/ARCHITECTURE_DECISIONS.md`](docs/ARCHITECTURE_DECISIONS.md#adr-002-single-frontend-app-role-based-not-three-separate-apps). |
| `apps/mobile-bff` | Express.js | Backend-for-frontend for the future mobile app |

## Quick start

```
cp .env.example .env
docker compose up -d

# first run only — create tables and seed a few reference services:
docker compose exec backend npx prisma migrate dev --name init
docker compose exec backend npm run db:seed
```

Then visit:
- Backend API docs (Swagger) → http://localhost:3000/docs
- Frontend (public site → `/`, client dashboard → `/dashboard`, admin → `/admin`) → http://localhost:3001
- Backend API → http://localhost:3000
- RabbitMQ management UI → http://localhost:15672 (guest/guest)

## Docs

- **[`docs/MASTER_PLAN.md`](docs/MASTER_PLAN.md) — start here.** One-file index of the entire SDLC (requirements → business logic → architecture → security → testing → deployment → maintenance), each section tagged ✅/⚠️/❌/📅 against what's actually built.
- [`docs/GIT_WORKFLOW.md`](docs/GIT_WORKFLOW.md) — branching strategy and local dev workflow
- [`docs/ARCHITECTURE_DECISIONS.md`](docs/ARCHITECTURE_DECISIONS.md) — recorded decisions (single frontend + RBAC, provider abstraction, etc.)
- [`docs/WEBSITE_PLAN.md`](docs/WEBSITE_PLAN.md) / [`docs/DASHBOARD_PLAN.md`](docs/DASHBOARD_PLAN.md) — page/section plans for the public site and client/admin dashboards
- **Before deploying to production**, read these in order — each has an honest "current state" section and a blocking action-items list:
  - [`docs/SECURITY_REQUIREMENTS.md`](docs/SECURITY_REQUIREMENTS.md)
  - [`docs/TESTING_STRATEGY.md`](docs/TESTING_STRATEGY.md)
  - [`docs/CICD_SPECIFICATION.md`](docs/CICD_SPECIFICATION.md)
  - [`docs/BACKUP_DISASTER_RECOVERY.md`](docs/BACKUP_DISASTER_RECOVERY.md)
  - [`docs/PRODUCTION_RELEASE_CHECKLIST.md`](docs/PRODUCTION_RELEASE_CHECKLIST.md) — the actual go/no-go checklist, cross-referencing all four above
- Business/product requirements and phased plan live in the parent folder: `../docs/REQUIREMENTS.md`, `../docs/PROJECT_PLAN.md`
