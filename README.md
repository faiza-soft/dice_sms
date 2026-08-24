# odoSMS

SMS/OTP virtual number rental platform — reseller marketplace on top of wholesale SMS providers (SMS-Man primary, 5sim secondary, GrizzlySMS niche fallback).

## Apps

| App | Tech | Purpose |
|---|---|---|
| `apps/backend` | NestJS + PostgreSQL + Prisma | Core API — auth, rentals, wallet, provider abstraction |
| `apps/client-dashboard` | Next.js | Logged-in user dashboard (rent numbers, wallet, history) |
| `apps/admin-dashboard` | Next.js | Internal admin panel (services, pricing, users, fraud) |
| `apps/website` | Next.js | Public landing/marketing site |
| `apps/mobile-bff` | Express.js | Backend-for-frontend for the future mobile app |

## Quick start

```
cp .env.example .env
docker compose up -d
```

Then visit:
- Client dashboard → http://localhost:3001
- Admin dashboard → http://localhost:3002
- Website → http://localhost:3003
- Backend API → http://localhost:3000
- RabbitMQ management UI → http://localhost:15672 (guest/guest)

## Docs

- [`docs/GIT_WORKFLOW.md`](docs/GIT_WORKFLOW.md) — branching strategy and local dev workflow
- Business/product requirements and phased plan live in the parent folder: `../docs/REQUIREMENTS.md`, `../docs/PROJECT_PLAN.md`
