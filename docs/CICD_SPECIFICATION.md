# odoSMS — CI/CD & Deployment Specification

## 1. Current state (honest baseline)

**No CI/CD pipeline exists yet.** Every build, test run, and deploy so far has been manual (`docker compose build`, `docker compose up`, `docker compose exec backend npx prisma migrate dev`) on a local machine. There is currently no staging or production environment — only local Docker development, matching `docs/GIT_WORKFLOW.md`. This document defines the target process to put in place before a real production deploy, and doubles as the spec for building it.

## 2. Environments

| Environment | Purpose | Runs from | Status |
|---|---|---|---|
| **Local dev** | Everyday development | `docker-compose.yml` on a developer's machine | ✅ Exists, working (verified end-to-end — see the QA notes in the `backend/mahbub` commit history) |
| **Staging** | Pre-production verification, UAT | `dev` branch | ❌ Not provisioned yet |
| **Production** | Real users, real money | `main` branch | ❌ Not provisioned yet |

Provisioning staging/production infrastructure is a prerequisite for the pipeline below, not something CI/CD config alone solves.

## 3. Pipeline stages (target)

### On every pull request (into `dev` or `main`)
1. Install dependencies (`npm ci` per workspace, or a single root install given the npm-workspaces setup).
2. Lint (`npm run lint` — already defined per-app).
3. Type-check (`tsc --noEmit` for backend and frontend — catches exactly the class of bug the manual QA pass found in `apps/backend`, see the "make the stack actually build and run" commit).
4. Run automated tests (once they exist — see `TESTING_STRATEGY.md`; until then this stage is a placeholder that should still run and report "0 tests" rather than being silently skipped, so the gap stays visible).
5. Build each Docker image (`docker compose build`) to catch build-breaking changes before merge — this is exactly the class of failure (dependency version mismatches, Prisma schema errors) hit during manual testing.

**A PR should not be mergeable into `dev` if any of the above fail.**

### On merge to `dev`
- Repeat the build step, then deploy the built images to **staging**.
- Run the migration (`prisma migrate deploy`, not `migrate dev` — `deploy` is the non-interactive, production-safe variant) against the staging database.
- Run a basic smoke test against staging (see the smoke-test list in `PRODUCTION_RELEASE_CHECKLIST.md` — the same list, pointed at staging).

### On merge to `main` (release)
- Per `GIT_WORKFLOW.md`, this only happens via a deliberate `dev` → `main` release PR, tagged (`v0.1.0-mvp`, etc.) — never a direct commit.
- Build production images, tag them with the release version (not just `latest`).
- Take a pre-deploy database backup (see `BACKUP_DISASTER_RECOVERY.md`) — non-negotiable before running migrations against production data.
- Run `prisma migrate deploy` against production.
- Deploy the new images.
- Run the production smoke test (`PRODUCTION_RELEASE_CHECKLIST.md`).

## 4. Suggested tooling

GitHub Actions is the natural fit given the repo already lives on GitHub-style branching (`GIT_WORKFLOW.md`) — a `.github/workflows/ci.yml` for the PR checks and a `.github/workflows/deploy.yml` (or a single workflow gated by branch) for the deploy stages. Nothing about this codebase requires a heavier CI system; introducing one would be the same kind of unnecessary complexity `ARCHITECTURE_DECISIONS.md` ADR-002 already argued against for the frontend split.

## 5. Rollback strategy

- **Application rollback**: redeploy the previous image tag. Since images are tagged per release (not just `latest`), this is a single command once the deploy target is chosen — no rebuild required.
- **Migration rollback**: Prisma migrations are forward-only by default. Before running a migration against production, review whether it's backward-compatible with the *currently deployed* application version for the duration of the deploy (the old app version must not crash against the new schema mid-rollout). For a destructive migration (column/table drop), deploy in two steps across two releases: (1) stop using the column in application code, (2) drop it in a later migration — never both in the same release.
- **Full incident rollback**: if a bad release corrupts data rather than just misbehaving, this becomes a `BACKUP_DISASTER_RECOVERY.md` event, not a simple redeploy.

## 6. Action items before production

1. Provision staging and production hosts/infrastructure (see `PRODUCTION_RELEASE_CHECKLIST.md` for the environment configuration this depends on).
2. Write the GitHub Actions workflow(s) described in §3.
3. Confirm `prisma migrate deploy` (not `migrate dev`) is what CI/CD actually runs — `migrate dev` can prompt interactively and is not safe for automation.
