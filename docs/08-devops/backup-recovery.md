# Backup &amp; Disaster Recovery

## Current Status: Dump/Restore Scripts Exist; Not Yet Scheduled Or Offsite

`scripts/backup-db.sh` and `scripts/restore-db.sh` exist and are tested (dump → restore into a throwaway Postgres container → row counts verified identical across every table). What they deliberately do **not** do yet, because it depends on a hosting decision that hasn't been made:

- **Not scheduled.** Nothing calls `backup-db.sh` automatically — no cron, no systemd timer. It has to be wired into whatever schedules jobs on the eventual production host.
- **Not offsite.** The script writes to `./backups/` on the same host running Postgres. A backup living on the same disk as the database it backs up survives a bad migration but not a lost/corrupted host — once a target exists (S3, another VPS, etc.), add an upload step after the script runs.
- **File backup:** Still not applicable — no file-storage feature exists in the product (no user uploads — see [`../07-security/security.md#file-upload-security`](../07-security/security.md)).
- **RPO / RTO:** Not defined.

## What This Means Operationally

Today, in this dev environment, a `docker compose exec postgres pg_dump` (via the script above) is one command away and known to work. **In production it means nothing yet** — a lost or corrupted production database still has no recovery path other than whatever ad hoc snapshot the hosting platform itself might provide, until the script above is actually scheduled and its output copied off-host on whatever infrastructure is eventually chosen.

## Recommendation Before Handling Real User Funds

Since this platform holds real financial balances (`users.balanceCents`) and an append-only transaction ledger, a backup/recovery plan is a **blocking** item before production use with real money, not an optional hardening step:

1. ~~Automated daily `pg_dump`~~ — the dump/restore mechanism now exists (`scripts/backup-db.sh`/`restore-db.sh`). Still needed: a schedule, and storage somewhere other than the same host as the database — both depend on where this ends up hosted.
2. ~~A tested restore procedure~~ — done once, against a throwaway container, with row counts verified. Worth re-running that test against whatever the real production restore target ends up being, not just this dev pass.
3. A backup taken immediately before every `prisma migrate deploy` run against production, specifically to recover from a migration that goes wrong mid-way (see [`../04-database/migrations.md`](../04-database/migrations.md)) — `backup-db.sh` can be called manually as this step today; not yet wired into the deploy process itself.
4. Defined RPO/RTO targets, agreed with the business — not present anywhere in the current documentation or code.

This section should be updated again once a hosting decision is made and items 1 and 3 are actually wired up — don't treat "scripts exist" as "backups are running in production."
