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
```

Then visit:
- Frontend (public site → `/`, client dashboard → `/dashboard`, admin → `/admin`) → http://localhost:3001
- Backend API → http://localhost:3000
- RabbitMQ management UI → http://localhost:15672 (guest/guest)

## Docs

- [`docs/GIT_WORKFLOW.md`](docs/GIT_WORKFLOW.md) — branching strategy and local dev workflow
- [`docs/ARCHITECTURE_DECISIONS.md`](docs/ARCHITECTURE_DECISIONS.md) — recorded decisions (single frontend + RBAC, provider abstraction, etc.)
- Business/product requirements and phased plan live in the parent folder: `../docs/REQUIREMENTS.md`, `../docs/PROJECT_PLAN.md`
