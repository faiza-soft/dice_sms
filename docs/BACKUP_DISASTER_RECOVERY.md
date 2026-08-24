# odoSMS — Backup & Disaster Recovery Plan

## 1. Current state (honest baseline)

As of this document, in local Docker development, PostgreSQL data lives in a single named Docker volume (`odosms_postgres_data`) on one machine, with **no backup process at all**. If that volume is lost, every user, balance, and rental record is gone. **This is acceptable for local development, not for production.** Everything below is the required plan before the production database holds real user balances.

## 2. What needs backing up, and what doesn't

| Store | Contains | Backup priority |
|---|---|---|
| **PostgreSQL** | Users, balances, rentals, transactions, services, provider accounts, admin audit log | **Critical** — this is the system of record. Financial data (`balanceCents`, `Transaction`) lives only here. |
| **Redis** | BullMQ job queue (rental-polling jobs) | Low — losing Redis mid-flight means some active rentals stop polling and simply expire (`RentalStatus.EXPIRED`) rather than resolve. No money is lost (a rental only charges on confirmed receipt, per `RentalPollingProcessor`) — annoying, not catastrophic. Not worth backing up; worth alerting on if it goes down. |
| **RabbitMQ** | `sms.received` domain events for the mobile push consumer | Low — a missed event means a missed push notification, not a missed charge or a data-loss event. Not backed up. |
| **Application code / Docker images** | — | Covered by Git (GitHub) + container registry, not a backup concern here. |

**Conclusion: PostgreSQL is the only store requiring a real backup strategy.**

## 3. Backup schedule & retention (target for production)

- **Frequency**: automated daily `pg_dump` (full logical backup), at a low-traffic hour.
- **Retention**: 30 daily backups + 12 monthly backups (keep the first successful backup of each month for a year), then age out.
- **Storage**: uploaded to off-host object storage (S3-compatible) immediately after each dump — a backup that lives on the same server as the database it backs up does not survive that server's failure.
- **Encryption**: backups encrypted at rest (either the storage provider's server-side encryption or `pg_dump | gpg` before upload) since they contain user emails, balances, and transaction history.

## 4. Restore procedure

1. Provision (or reuse) a PostgreSQL 16 instance matching `docker-compose.yml`'s image.
2. Pull the target backup file from object storage.
3. `pg_restore` (or `psql < dump.sql` for a plain-text dump) into a **freshly created** database — never restore over a live database without first confirming this is an intentional disaster-recovery event, not an accidental overwrite.
4. Run `npx prisma migrate deploy` to confirm the restored schema matches the current migration history (catches the case where the backup predates a since-applied migration).
5. Point `DATABASE_URL` at the restored instance, redeploy the backend, and run the smoke test from `PRODUCTION_RELEASE_CHECKLIST.md`.

## 5. Restore testing (the part most teams skip)

A backup nobody has ever restored is a hope, not a plan. **Schedule a monthly restore drill**: pull the latest backup, restore it into a throwaway staging database, and verify:
- The restore completes without error.
- Row counts on `users` and `transactions` are sane (not zero, not obviously truncated).
- A test login against the restored data succeeds.

Log the result of each drill (date, backup tested, pass/fail) — this log is itself evidence the DR plan works, for anyone auditing the business later.

## 6. Recovery objectives

| Metric | Target |
|---|---|
| **RPO** (Recovery Point Objective — max acceptable data loss) | 24 hours (one daily backup cycle). If this isn't acceptable once real transaction volume exists, move to continuous WAL archiving / point-in-time recovery instead of daily dumps. |
| **RTO** (Recovery Time Objective — max acceptable downtime) | A few hours — bounded mostly by how fast a fresh Postgres instance can be provisioned and the backup restored, not by the restore itself. |

## 7. Disaster scenarios covered

- **Database corruption or accidental data deletion** (e.g. a bad admin balance-adjustment script, a botched migration) → restore from the most recent pre-incident backup.
- **Host/server total loss** → provision new infrastructure, restore from off-host backup, redeploy application containers against it.
- **Deploy-time schema migration failure** → covered separately in `CICD_SPECIFICATION.md`'s rollback strategy (application-level rollback, not a full DR event).

## 8. Action items before production

1. Stand up the automated daily `pg_dump` → object storage pipeline (a cron job or the hosting provider's managed-Postgres backup feature, whichever the eventual production host supports).
2. Put the first monthly restore drill on the calendar the same week the production database goes live — not "eventually."
