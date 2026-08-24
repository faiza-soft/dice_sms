# odoSMS — Git Branching & Local Dev Workflow

## 1. Repository shape

One monorepo, one `docker compose up`. Everything the project needs — database, message broker, cache, and every app — lives in this single repo and starts together.

```
odosms/
├── docker-compose.yml
├── .env.example
├── package.json          (npm workspaces root)
├── docs/
│   └── GIT_WORKFLOW.md    (this file)
└── apps/
    ├── backend/           NestJS core API
    ├── client-dashboard/  Next.js — logged-in user dashboard
    ├── admin-dashboard/   Next.js — internal admin panel
    ├── website/           Next.js — public landing/marketing site
    ├── mobile-bff/        Express.js — backend-for-frontend for the mobile app
    └── mobile/            (Phase 2) React Native app
```

**Why three separate Next.js apps instead of one with route groups**: the admin dashboard should never ship in the same JS bundle as the public website or the client dashboard — separating them is a real security boundary (admin routes/secrets/code never reach a public bundle), and it lets each one deploy, scale, and release independently.

---

## 2. Branch structure

### Permanent branches
| Branch | Purpose | Rule |
|---|---|---|
| `main` | Production | Only ever receives a merge **from `dev`**, only at an actual release. Never commit directly. |
| `dev` | Integration | Every feature branch merges here first. This is the "always green, reflects the whole team's combined work" branch. Never commit directly — always via PR from a feature branch. |

### Feature branches — naming convention

**Pattern:** `<area>/<developer-name>`

| Area | Branch prefix | Folder it maps to |
|---|---|---|
| Backend (NestJS API) | `backend/<name>` | `apps/backend` |
| Client Dashboard | `client-dashboard/<name>` | `apps/client-dashboard` |
| Admin Dashboard | `admin-dashboard/<name>` | `apps/admin-dashboard` |
| Landing / Public Website | `website/<name>` | `apps/website` |
| Mobile BFF | `mobile-bff/<name>` | `apps/mobile-bff` |
| Mobile App (Phase 2) | `mobile/<name>` | `apps/mobile` |
| Infra / Docker / CI / docs | `infra/<name>` | root-level files, `docs/` |

Example from the current team: `backend/mahbub`, `client-dashboard/mahbub`, `admin-dashboard/mahbub`, `website/mahbub`.

**A note for when the team grows past one active branch per person per area**: `<area>/<name>` collides once someone has two things in flight on the same app at once. The moment that happens, switch that person's new branches to `<area>/<name>-<short-task>` (e.g. `backend/mahbub-wallet-ledger`, `backend/mahbub-webhook-retry`) so branch names stay unique and self-describing. No need to rename existing branches — just start the new convention going forward.

### Flow diagram
```
backend/<name>            ─┐
client-dashboard/<name>   ─┤
admin-dashboard/<name>    ─┼──►  dev  (integration, always green)  ──►  main  (production, release only)
website/<name>             ─┤
mobile-bff/<name>          ─┘

hotfix/<name>  (branched from main, merged back into BOTH main and dev)
```

### Rules
1. **Never** commit directly to `main` or `dev`.
2. Branch off the latest `dev`:
   ```
   git checkout dev
   git pull
   git checkout -b client-dashboard/mahbub
   ```
3. Commit and push regularly to your feature branch.
4. Open a PR targeting `dev` — not `main`.
5. Prefer **squash-merge** into `dev` so history stays one clean commit per feature.
6. `dev` is what staging deploys from (once CI/CD is wired up — see `PROJECT_PLAN.md` Phase 1).
7. `main` only moves forward via a release PR **`dev` → `main`**, tagged (e.g. `v0.1.0-mvp`). This is the "last, at the very end" step you described.
8. Production hotfixes: branch `hotfix/<name>` off `main`, fix, merge back into **both** `main` and `dev` immediately so `dev` never drifts from a shipped fix.

## 3. Commit message convention

Use [Conventional Commits](https://www.conventionalcommits.org/): `feat(client-dashboard): add rent-number form`, `fix(backend): correct balance rounding`, `chore(infra): add docker-compose healthchecks`. This keeps a changelog generatable later and makes `git log` skimmable per app (`git log --grep="(backend)"`).

## 4. Docker-first local development

- Bring up the entire stack from the repo root: `docker compose up -d` (or `npm run docker:up`).
- Every app has its own `Dockerfile.dev` that mounts live source for hot reload — nobody needs Postgres/RabbitMQ/Redis/Node installed on their own machine, only Docker.
- Ports:

| Service | Port |
|---|---|
| backend (NestJS) | 3000 |
| client-dashboard | 3001 |
| admin-dashboard | 3002 |
| website | 3003 |
| mobile-bff | 4001 |
| PostgreSQL | 5432 |
| RabbitMQ (AMQP) | 5672 |
| RabbitMQ management UI | 15672 |
| Redis | 6379 |

- Copy `.env.example` → `.env` before the first run and fill in real provider/payment keys as they become available — the stack runs with placeholder dev values otherwise.

## 5. First-time branch setup (already applied to this repo)

```
git init
git add .
git commit -m "chore: initial odoSMS monorepo scaffold"
git branch -M main
git checkout -b dev
git checkout -b backend/mahbub dev
git checkout -b client-dashboard/mahbub dev
git checkout -b admin-dashboard/mahbub dev
git checkout -b website/mahbub dev
git checkout dev
```
