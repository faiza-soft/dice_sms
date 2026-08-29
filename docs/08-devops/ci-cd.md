# CI/CD

## Current Status: Not Implemented

No `.github/workflows/` directory, no other CI configuration file (`.gitlab-ci.yml`, `Jenkinsfile`, `.circleci/`, etc.) exists anywhere in the repository. Tests, linting, and builds are run manually today.

## Git Workflow (What Exists)

- Branches are organized **per work area**, not per app: `client-dashboard/<name>`, `admin-dashboard/<name>`, `website/<name>`, `backend/<name>`, `infra/<name>`, `mobile-bff/<name>`, `dev`, `main` were observed in the repository's branch list. All of them target the same single `apps/frontend`/`apps/backend` — the naming reflects area of work, not a separate deployable.
- The established working convention (per this project's own practice, not a tooling-enforced rule): work happens on a named branch, never directly on `main`; `main` is only updated by an explicit merge once changes are verified.

## What a CI Pipeline Would Run (Recommended, Not Built)

Given what already exists and passes manually:

```yaml
# Illustrative only — no such file exists in the repository today.
on: [pull_request]
jobs:
  backend:
    steps:
      - run: npm install --workspace=@odosms/backend
      - run: npx tsc --noEmit          # typecheck
      - run: npm run lint
      - run: npm test                   # 4 spec files today
  frontend:
    steps:
      - run: npm install --workspace=@odosms/frontend
      - run: npx tsc --noEmit
      - run: npm run lint
      - run: npm run build              # next build as a build-correctness check
```

## Deployment Promotion

**Not implemented.** No environment-promotion pipeline (dev → staging → production) exists in tooling; any promotion today is manual (merge to `main`, then a manual deploy step — see [`deployment.md`](deployment.md)).

## Recommendation

Given the backend already has a configured Jest suite and both apps have working `lint`/`build` scripts, the highest-leverage first CI addition is a pull-request-triggered workflow running exactly the four backend steps above plus the frontend build/typecheck — this would catch regressions before merge without requiring any new tooling to be built, only wired up.
