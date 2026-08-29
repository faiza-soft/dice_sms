# Backup &amp; Disaster Recovery

## Current Status: Not Implemented

No automated backup pipeline, backup script, or backup-related configuration exists anywhere in the repository. This section states that plainly rather than describing a hypothetical process as if it exists.

- **Database backup:** Not implemented. `docker-compose.yml`'s `postgres_data` is a Docker named volume, which persists across container restarts but is not itself a backup (it lives on the same host, with no offsite/point-in-time copy).
- **File backup:** No file-storage feature exists in the product (no user uploads — see [`../07-security/security.md#file-upload-security`](../07-security/security.md)), so there is nothing beyond the database to back up today.
- **Backup frequency, storage location, retention:** Not applicable — none configured.
- **Restore procedure:** Not documented or tested, because no backup exists to restore from.
- **RPO / RTO:** Not defined.

## What This Means Operationally

As of this writing, **a lost or corrupted production database has no recovery path other than whatever ad hoc snapshot the hosting platform itself might provide** (e.g. a managed Postgres provider's own automatic backups, if one is used — this is an infrastructure choice outside this codebase, not something the application configures).

## Recommendation Before Handling Real User Funds

Since this platform holds real financial balances (`users.balanceCents`) and an append-only transaction ledger, a backup/recovery plan is a **blocking** item before production use with real money, not an optional hardening step:

1. Automated daily `pg_dump` (or the managed database provider's equivalent), stored somewhere other than the same host as the database.
2. A tested restore procedure, run at least once against a non-production database, before relying on it.
3. A backup taken immediately before every `prisma migrate deploy` run against production, specifically to recover from a migration that goes wrong mid-way (see [`../04-database/migrations.md`](../04-database/migrations.md)).
4. Defined RPO/RTO targets, agreed with the business — not present anywhere in the current documentation or code.

This entire section should be rewritten once a real backup solution is chosen and implemented — do not treat the recommendation above as a description of a system that already exists.
