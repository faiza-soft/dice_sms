# 21 — Backup & Recovery Documentation

Source of truth: `docs/BACKUP_DISASTER_RECOVERY.md`. This document restates it in the numbered package format without altering any stated plan.

## 21.1 Current State (Honest Baseline)

In local Docker development, PostgreSQL data lives in a single named Docker volume (`odosms_postgres_data`) on one machine, with **no backup process at all**. If that volume is lost, every user, balance, and rental record is gone. This is acceptable for local development, not for production — the plan below is required before the production database holds real user balances.

## 21.2 What Needs Backing Up

| Store | Contains | Backup priority |
|---|---|---|
| PostgreSQL | Users, balances, rentals, transactions, services, provider accounts, admin audit log | **Critical** — the system of record. Financial data (`balanceCents`, `Transaction`) lives only here. |
| Redis | BullMQ job queue (rental-polling jobs) | Low — losing Redis mid-flight means some active rentals stop polling and simply expire (`RentalStatus.EXPIRED`) rather than resolve. No money is lost (a rental only charges on confirmed receipt, per `RentalPollingProcessor` / BR-001) — annoying, not catastrophic. Not worth backing up; worth alerting on if it goes down. |
| RabbitMQ | `sms.received` domain events for the mobile push consumer | Low — a missed event means a missed push notification, not a missed charge or a data-loss event (`24-notification-system.md`). Not backed up. |
| Application code / Docker images | — | Covered by Git + container registry, not a backup concern here. |

**Conclusion: PostgreSQL is the only store requiring a real backup strategy.**

## 21.3 Backup Schedule & Retention (Target for Production)

- **Frequency**: automated daily `pg_dump` (full logical backup), at a low-traffic hour.
- **Retention**: 30 daily backups + 12 monthly backups (keep the first successful backup of each month for a year), then age out.
- **Storage**: uploaded to off-host object storage (S3-compatible) immediately after each dump — a backup living on the same server as the database it backs up does not survive that server's failure.
- **Encryption**: backups encrypted at rest (the storage provider's server-side encryption, or `pg_dump | gpg` before upload) since they contain user emails, balances, and transaction history.

## 21.4 Restore Procedure

1. Provision (or reuse) a PostgreSQL 16 instance matching `docker-compose.yml`'s image.
2. Pull the target backup file from object storage.
3. `pg_restore` (or `psql < dump.sql` for a plain-text dump) into a **freshly created** database — never restore over a live database without first confirming this is an intentional disaster-recovery event, not an accidental overwrite.
4. Run `npx prisma migrate deploy` to confirm the restored schema matches the current migration history (catches the case where the backup predates a since-applied migration).
5. Point `DATABASE_URL` (`19-environment-configuration.md`) at the restored instance, redeploy the backend, and run the smoke test from `30-production-readiness-checklist.md`.

## 21.5 Restore Testing

A backup nobody has ever restored is a hope, not a plan. **Schedule a monthly restore drill**: pull the latest backup, restore it into a throwaway staging database, and verify:
- The restore completes without error.
- Row counts on `users` and `transactions` are sane (not zero, not obviously truncated).
- A test login against the restored data succeeds.

Log the result of each drill (date, backup tested, pass/fail) — this log is itself evidence the DR plan works, for anyone auditing the business later.

## 21.6 Recovery Objectives

| Metric | Target |
|---|---|
| RPO (Recovery Point Objective) | 24 hours (one daily backup cycle). If unacceptable once real transaction volume exists, move to continuous WAL archiving / point-in-time recovery instead of daily dumps. |
| RTO (Recovery Time Objective) | A few hours — bounded mostly by how fast a fresh Postgres instance can be provisioned and the backup restored. |

## 21.7 Disaster Scenarios Covered

- **Database corruption or accidental data deletion** (e.g. a bad admin balance-adjustment script, a botched migration) → restore from the most recent pre-incident backup.
- **Host/server total loss** → provision new infrastructure, restore from off-host backup, redeploy application containers against it.
- **Deploy-time schema migration failure** → covered separately in `18-cicd.md` §18.5's rollback strategy (application-level rollback, not a full DR event).

## 21.8 Action Items Before Production

1. Stand up the automated daily `pg_dump` → object storage pipeline (a cron job or the hosting provider's managed-Postgres backup feature, whichever the eventual production host supports).
2. Put the first monthly restore drill on the calendar the same week the production database goes live — not "eventually."
