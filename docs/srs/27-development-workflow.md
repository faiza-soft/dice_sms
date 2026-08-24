# 27 — Project Development Workflow

Source of truth for this document is `docs/GIT_WORKFLOW.md`; this page restates it in the numbered-package format without altering any rule.

## 27.1 Repository Shape

One monorepo (npm workspaces), one `docker compose up` for the entire stack (database, message broker, cache, and every app together).

```
odosms/
├── docker-compose.yml
├── .env.example
├── package.json          (npm workspaces root)
├── docs/
└── apps/
    ├── backend/    NestJS core API
    ├── frontend/   Next.js — ONE app: public site + client dashboard + admin
    │               dashboard, separated by role-based route access, not by
    │               separate deployables (ADR-002)
    ├── mobile-bff/ Express.js — backend-for-frontend for the mobile app
    └── mobile/     (Phase 2) React Native app
```

## 27.2 Branch Structure

### Permanent branches

| Branch | Purpose | Rule |
|---|---|---|
| `main` | Production | Only ever receives a merge from `dev`, only at an actual release. Never commit directly. |
| `dev` | Integration | Every feature branch merges here first. Never commit directly — always via a feature branch. |

### Feature branches — `<area>/<developer-name>`

| Area of work | Branch prefix | Folder(s) touched |
|---|---|---|
| Backend (NestJS API) | `backend/<name>` | `apps/backend` |
| Frontend — client dashboard | `client-dashboard/<name>` | `apps/frontend/src/app/(client)/**` |
| Frontend — admin dashboard | `admin-dashboard/<name>` | `apps/frontend/src/app/(admin)/**` |
| Frontend — public website | `website/<name>` | `apps/frontend/src/app/(public)/**` |
| Mobile BFF | `mobile-bff/<name>` | `apps/mobile-bff` |
| Mobile App (Phase 2) | `mobile/<name>` | `apps/mobile` |
| Infra / Docker / CI / docs | `infra/<name>` | root-level files, `docs/` |

Each Next.js route group maps 1:1 onto a frontend branch prefix, so parallel work on different areas of the single frontend app stays low-conflict even though every branch ultimately lands in the same `dev` branch.

**Naming collision rule**: once a person has two things in flight in the same area at once, switch to `<area>/<name>-<short-task>` (e.g. `backend/mahbub-wallet-ledger`) going forward — existing branches are not renamed retroactively.

### Flow

```
backend/<name>            ─┐
client-dashboard/<name>   ─┤   (all land in apps/frontend, different route groups)
admin-dashboard/<name>    ─┼──►  dev  (integration)  ──►  main  (production, release only)
website/<name>             ─┤
mobile-bff/<name>          ─┘

hotfix/<name>  (branched from main, merged back into BOTH main and dev)
```

### Rules

1. Never commit directly to `main` or `dev`.
2. Branch off the latest `dev`: `git checkout dev && git pull && git checkout -b <area>/<name>`.
3. Commit and push regularly to the feature branch.
4. Open a PR targeting `dev`, not `main`.
5. Prefer squash-merge into `dev` so history stays one clean commit per feature.
6. `dev` is what staging deploys from once CI/CD is wired up (`18-cicd.md`).
7. `main` only moves forward via a release PR `dev → main`, tagged (e.g. `v0.1.0-mvp`) — the final step of a release.
8. Production hotfixes: branch `hotfix/<name>` off `main`, fix, merge back into **both** `main` and `dev` immediately so `dev` never drifts from a shipped fix.

## 27.3 Commit Message Convention

[Conventional Commits](https://www.conventionalcommits.org/): `type(scope): description` — e.g. `feat(admin-dashboard): add services CRUD table`, `fix(backend): correct balance rounding`, `chore(infra): add docker-compose healthchecks`.

## 27.4 Docker-First Local Development

- Bring up the entire stack from the repo root: `docker compose up -d` (or `npm run docker:up`).
- Every app has its own `Dockerfile.dev` mounting live source for hot reload — no local Postgres/RabbitMQ/Redis/Node install is required, only Docker.
- Copy `.env.example` → `.env` before the first run; the stack runs on placeholder dev values otherwise (`19-environment-configuration.md`).

| Service | Port |
|---|---|
| backend (NestJS) | 3000 |
| frontend (Next.js) | 3001 |
| mobile-bff | 4001 |
| PostgreSQL | 5432 |
| RabbitMQ (AMQP) | 5672 |
| RabbitMQ management UI | 15672 |
| Redis | 6379 (remapped to host `6380` in this environment to avoid a local port conflict — internal Docker-network address unaffected, `19-environment-configuration.md`) |

## 27.5 Definition of Done (working convention observed on this project)

Not a formally separate written policy, but the pattern followed for every module built to date: implement → verify via real `docker compose` execution (not code review alone) → fix any bugs surfaced → write/extend unit tests for the highest-business-risk logic touched → commit on the correct area branch → merge to `dev` → sync sibling feature branches to `dev`'s tip so no branch silently drifts behind. **Recommendation**: formalize this as a written PR checklist once the team grows past a single contributor, so it survives beyond being an observed habit.
