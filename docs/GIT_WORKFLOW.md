# odoSMS — Git Branching & Local Dev Workflow

## 1. Repository shape

One monorepo, one `docker compose up`. Everything the project needs — database, message broker, cache, and every app — lives in this single repo and starts together.

```
odosms/
├── docker-compose.yml
├── .env.example
├── package.json          (npm workspaces root)
├── docs/
│   ├── GIT_WORKFLOW.md            (this file)
│   └── ARCHITECTURE_DECISIONS.md  (recorded decisions + why)
└── apps/
    ├── backend/    NestJS core API
    ├── frontend/   Next.js — ONE app: public website + client dashboard + admin
    │               dashboard, separated by role-based route access, not by
    │               separate deployables (see ARCHITECTURE_DECISIONS.md ADR-002)
    ├── mobile-bff/ Express.js — backend-for-frontend for the mobile app
    └── mobile/     (Phase 2) React Native app
```

---

## 2. Branch structure

### Permanent branches
| Branch | Purpose | Rule |
|---|---|---|
| `main` | Production | Only ever receives a merge **from `dev`**, only at an actual release. Never commit directly. |
| `dev` | Integration | Every feature branch merges here first. Always reflects the whole team's combined work. Never commit directly — always via PR from a feature branch. |

### Feature branches — naming convention

**Pattern:** `<area>/<developer-name>`

Branches are named by **area of work**, not by which deployable app that area lives in — `frontend` is a single app, but the three areas inside it (public site, client dashboard, admin dashboard) still get their own branch namespace so two people can work on different parts of `apps/frontend` at once without stepping on each other.

| Area of work | Branch prefix | Folder(s) touched |
|---|---|---|
| Backend (NestJS API) | `backend/<name>` | `apps/backend` |
| Frontend — client dashboard pages | `client-dashboard/<name>` | `apps/frontend/src/app/(client)/**` |
| Frontend — admin dashboard pages | `admin-dashboard/<name>` | `apps/frontend/src/app/(admin)/**` |
| Frontend — public website/landing | `website/<name>` | `apps/frontend/src/app/(public)/**` |
| Mobile BFF | `mobile-bff/<name>` | `apps/mobile-bff` |
| Mobile App (Phase 2) | `mobile/<name>` | `apps/mobile` |
| Infra / Docker / CI / docs | `infra/<name>` | root-level files, `docs/` |

Example from the current team: `backend/mahbub`, `client-dashboard/mahbub`, `admin-dashboard/mahbub`, `website/mahbub`.

**Why this still works with one frontend app**: `apps/frontend/src/app` is split into three Next.js route groups — `(public)`, `(client)`, `(admin)` — that map 1:1 onto the three branch prefixes above. A branch named `admin-dashboard/mahbub` only ever touches files under `(admin)/`, so merge conflicts between people working different areas stay rare even though everything lands in the same app and the same `dev` branch.

**A note for when the team grows past one active branch per person per area**: `<area>/<name>` collides once someone has two things in flight on the same area at once. The moment that happens, switch that person's new branches to `<area>/<name>-<short-task>` (e.g. `backend/mahbub-wallet-ledger`, `admin-dashboard/mahbub-fraud-view`) so branch names stay unique and self-describing. No need to rename existing branches — just start the new convention going forward.

### Flow diagram
```
backend/<name>            ─┐
client-dashboard/<name>   ─┤   (all land in apps/frontend, different route groups)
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
7. `main` only moves forward via a release PR **`dev` → `main`**, tagged (e.g. `v0.1.0-mvp`). This is the "last, at the very end" step.
8. Production hotfixes: branch `hotfix/<name>` off `main`, fix, merge back into **both** `main` and `dev` immediately so `dev` never drifts from a shipped fix.

## 3. Commit message convention

Use [Conventional Commits](https://www.conventionalcommits.org/): `feat(admin-dashboard): add services CRUD table`, `fix(backend): correct balance rounding`, `chore(infra): add docker-compose healthchecks`. Keeps a changelog generatable later and makes `git log` skimmable per area (`git log --grep="(backend)"`).

## 4. Docker-first local development

- Bring up the entire stack from the repo root: `docker compose up -d` (or `npm run docker:up`).
- Every app has its own `Dockerfile.dev` that mounts live source for hot reload — nobody needs Postgres/RabbitMQ/Redis/Node installed on their own machine, only Docker.
- Ports:

| Service | Port |
|---|---|
| backend (NestJS) | 3000 |
| frontend (Next.js — public site + client + admin) | 3001 |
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
git checkout -b mobile-bff/mahbub dev
git checkout dev
```
