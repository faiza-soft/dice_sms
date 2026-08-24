# 18 — CI/CD Documentation

Source of truth: `docs/CICD_SPECIFICATION.md`. This document restates it in the numbered package format without altering any stated plan.

## 18.1 Current State (Honest Baseline)

**No CI/CD pipeline exists yet.** Every build, test run, and deploy so far has been manual (`docker compose build`, `docker compose up`, `docker compose exec backend npx prisma migrate dev`) on a local machine. There is currently no staging or production environment — only local Docker development (`27-development-workflow.md`).

## 18.2 Environments

| Environment | Purpose | Runs from | Status |
|---|---|---|---|
| Local dev | Everyday development | `docker-compose.yml` on a developer's machine | Exists, working — verified end-to-end during this project's QA pass |
| Staging | Pre-production verification, UAT | `dev` branch | Not provisioned yet |
| Production | Real users, real money | `main` branch | Not provisioned yet |

Provisioning staging/production infrastructure is a prerequisite for the pipeline below, not something CI/CD config alone solves.

## 18.3 Pipeline Stages (Target — Not Yet Built)

### On every pull request (into `dev` or `main`)
1. Install dependencies (`npm ci` per workspace, or a single root install given the npm-workspaces setup).
2. Lint (`npm run lint` — already defined per-app, `26-coding-standards.md` §26.2).
3. Type-check (`tsc --noEmit` for backend and frontend).
4. Run automated tests — currently 21 unit tests exist (`15-testing.md`); this stage should run and report the real count even while coverage is partial, rather than being silently skipped.
5. Build each Docker image (`docker compose build`) to catch build-breaking changes before merge — this is exactly the class of failure (dependency version mismatches, Prisma schema errors) documented in `16-qa-bug-management.md` §16.2.

**A PR must not be mergeable into `dev` if any of the above fail.**

### On merge to `dev`
- Repeat the build step, then deploy the built images to staging.
- Run the migration (`prisma migrate deploy`, not `migrate dev` — `deploy` is the non-interactive, production-safe variant).
- Run a basic smoke test against staging (same list as `30-production-readiness-checklist.md`, pointed at staging).

### On merge to `main` (release)
- Per `27-development-workflow.md`, only via a deliberate `dev → main` release PR, tagged (e.g. `v0.1.0-mvp`) — never a direct commit.
- Build production images, tag them with the release version (not just `latest`).
- Take a pre-deploy database backup (`21-backup-recovery.md`) — non-negotiable before running migrations against production data.
- Run `prisma migrate deploy` against production.
- Deploy the new images.
- Run the production smoke test (`30-production-readiness-checklist.md`).

## 18.4 Suggested Tooling

GitHub Actions is the natural fit given the repo's branching model (`27-development-workflow.md`) — a `.github/workflows/ci.yml` for PR checks and a `.github/workflows/deploy.yml` (or a single branch-gated workflow) for the deploy stages. No heavier CI system is justified at current scope — consistent with the "avoid unnecessary complexity" reasoning behind ADR-002 (`06-system-architecture.md`).

## 18.5 Rollback Strategy

- **Application rollback**: redeploy the previous image tag — a single command once the deploy target is chosen, since images are tagged per release, not just `latest`.
- **Migration rollback**: Prisma migrations are forward-only by default. Before running a migration against production, review whether it's backward-compatible with the currently deployed application version for the duration of the deploy. For a destructive migration (column/table drop), deploy in two steps across two releases: (1) stop using the column in application code, (2) drop it in a later migration — never both in the same release.
- **Full incident rollback**: if a bad release corrupts data rather than just misbehaving, this becomes a `21-backup-recovery.md` event, not a simple redeploy.

## 18.6 Action Items Before Production

1. Provision staging and production hosts/infrastructure (`19-environment-configuration.md` §19.3 dependency).
2. Write the GitHub Actions workflow(s) described in §18.3.
3. Confirm `prisma migrate deploy` (not `migrate dev`) is what CI/CD actually runs — `migrate dev` can prompt interactively and is not safe for automation.
