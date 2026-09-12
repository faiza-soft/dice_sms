# CI/CD

## Current Status: Implemented

`.github/workflows/ci.yml` exists and runs on every pull request, every push to `main`, and on demand (`workflow_dispatch`).

## Git Workflow (What Exists)

- Branches are organized **per work area**, not per app: `client-dashboard/<name>`, `admin-dashboard/<name>`, `website/<name>`, `backend/<name>`, `infra/<name>`, `mobile-bff/<name>`, `dev`, `main` were observed in the repository's branch list. All of them target the same single `apps/frontend`/`apps/backend` — the naming reflects area of work, not a separate deployable.
- The established working convention (per this project's own practice, not a tooling-enforced rule): work happens on a named branch, never directly on `main`; `main` is only updated by an explicit merge once changes are verified. In practice this means a direct fast-forward merge, not a GitHub pull request — the workflow's `push: branches: [main]` trigger exists specifically because `pull_request` alone would mean CI never fires.

## What the Pipeline Runs

```yaml
# See .github/workflows/ci.yml for the real, current file.
on:
  pull_request:
  push:
    branches: [main]
  workflow_dispatch:
jobs:
  backend:
    steps:
      - run: npm install --workspace=@odosms/backend --include-workspace-root
      - run: npx prisma generate         # no postinstall hook — see Dockerfile.dev
      - run: npx tsc --noEmit            # typecheck
      - run: npm run lint:ci
      - run: npm test                     # 15 spec files, 150 tests today
  mobile-bff:
    steps:
      - run: npm install --workspace=@odosms/mobile-bff --include-workspace-root
      - run: npx tsc --noEmit
      - run: npm run lint:ci              # no test step — no test files/script exist yet
      - run: npm run build
  frontend:
    steps:
      - run: npm install --workspace=@odosms/frontend --include-workspace-root
      - run: npx tsc --noEmit
      - run: npm run lint
      - run: npm test                     # jest + @testing-library/react, 3 spec files today
      - run: npm run build                # next build as a build-correctness check
```

No database/queue services are spun up for any job — every backend spec mocks `PrismaService` directly, and the frontend suite is pure component/unit tests (jsdom, no network). `next build` succeeds without a reachable backend too: every page that calls `backendFetch` uses `cache: 'no-store'`, which opts it out of static generation, so `next build` never actually calls out during the build itself (confirmed locally with `CORE_API_URL` pointed at an unreachable host — exit 0, all such routes rendered `ƒ`/dynamic).

The backend job uses `npm run lint:ci` (check-only, no `--fix`), not `npm run lint` — `--fix` would silently auto-correct formatting violations on CI's own ephemeral checkout and exit 0 without ever failing the build. `mobile-bff` follows the same `lint:ci` convention from the start.

## Deployment Promotion

**Not implemented.** No environment-promotion pipeline (dev → staging → production) exists in tooling; any promotion today is manual (merge to `main`, then a manual deploy step — see [`deployment.md`](deployment.md)).
