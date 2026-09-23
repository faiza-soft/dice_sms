# Backup &amp; Disaster Recovery

## Current Status: Dump/Restore Scripts Exist; Not Yet Scheduled Or Offsite; Script Now Out of Sync With the Compose Setup

`scripts/backup-db.sh` and `scripts/restore-db.sh` exist and were tested (dump → restore into a throwaway Postgres container → row counts verified identical across every table) **before** the 2026-09-22 infrastructure change described below. What they deliberately do **not** do yet, because it depends on a hosting decision that hasn't been made:

- **Not scheduled.** Nothing calls `backup-db.sh` automatically — no cron, no systemd timer. It has to be wired into whatever schedules jobs on the eventual production host.
- **Not offsite.** The script writes to `./backups/` on whatever host runs it. A backup living on the same disk as the database it backs up survives a bad migration but not a lost/corrupted host — once a target exists (S3, another VPS, etc.), add an upload step after the script runs.
- **File backup:** Still not applicable — no file-storage feature exists in the product (no user uploads — see [`../07-security/security.md#file-upload-security`](../07-security/security.md)).
- **RPO / RTO:** Not defined.

**No local Postgres runs anywhere as of 2026-09-22.** Both `docker-compose.yml` and `docker-compose.prod.yml` had their local `postgres` service, its volume, and `depends_on: postgres` entries removed — every environment now connects to one shared external Postgres server via `DATABASE_URL`, with two separate databases on that server (`dicesms` for production, `dicesms_local` for local dev). `scripts/backup-db.sh` still runs `docker compose exec -T postgres pg_dump …`, which targets a `postgres` compose service that no longer exists in either compose file — as written, the script no longer works against either environment. Backing up now means running `pg_dump` directly against the shared server's connection string (from `DATABASE_URL`), not through `docker compose exec`; that update hasn't been made to the script yet.

## What This Means Operationally

A lost or corrupted database — production or the shared server's local-dev database — currently has no tested recovery path: the existing `backup-db.sh`/`restore-db.sh` scripts assume a local `postgres` compose service that was removed, and no replacement script targeting the shared external server exists yet. Beyond whatever ad hoc snapshot the shared Postgres server's own host/provider might offer, there is no working backup mechanism today.

## Recommendation Before Handling Real User Funds

Since this platform holds real financial balances (`users.balanceCents`) and an append-only transaction ledger, a backup/recovery plan is a **blocking** item before production use with real money, not an optional hardening step:

1. **Automated daily `pg_dump`** — the dump/restore mechanism exists (`scripts/backup-db.sh`/`restore-db.sh`) but, per the 2026-09-22 change above, `backup-db.sh` still targets a local `postgres` compose service that has been removed, so it needs updating to `pg_dump` the shared external server directly before it can be relied on again. Still also needed: a schedule, and storage somewhere other than the same host as the database — both depend on where this ends up hosted.
2. ~~A tested restore procedure~~ — done once, against a throwaway container, with row counts verified, but that test predates the move to a shared external Postgres server. Worth re-running against the shared server once the script is updated.
3. A backup taken immediately before every `prisma migrate deploy` run against production, specifically to recover from a migration that goes wrong mid-way (see [`../04-database/migrations.md`](../04-database/migrations.md)) — `backup-db.sh` can be called manually as this step today; not yet wired into the deploy process itself.
4. Defined RPO/RTO targets, agreed with the business — not present anywhere in the current documentation or code.

This section should be updated again once a hosting decision is made and items 1 and 3 are actually wired up — don't treat "scripts exist" as "backups are running in production."
