# Maintenance Guide

## Routine Tasks (Recommended — No Automated Tooling Exists for Any of These Yet)

| Task | Frequency | How (today, manually) |
|---|---|---|
| Database backup | Daily | **Not automated** — see [`backup-recovery.md`](../08-devops/backup-recovery.md) |
| Dependency updates | Monthly | `npm outdated` in each workspace, then test before upgrading |
| Security updates | As released | Watch for advisories on `argon2`, `jsonwebtoken`, `next`, `prisma` in particular — all security-critical |
| Log review | Ongoing | **No centralized log aggregation exists** — `docker compose logs` only, lost on container recreation |
| Stale pending-deposit cleanup | Automatic | `PendingDepositExpiryCron` already runs on schedule — no manual action needed |
| Provider health check | Ongoing | `/admin` Overview shows the primary provider's live health status |

## Cache

**Not applicable** — no general-purpose read cache exists (Redis is used only for BullMQ job storage). Nothing to invalidate or clear.

## Queue Workers

The BullMQ-backed rental poller and the deposit-expiry cron run **inside the backend process itself** — there is no separate worker deployment to keep running independently. Restarting the `backend` container is sufficient to restart these.

## Dependency Update Notes

- Money/security-critical: `argon2`, `otplib`, `google-auth-library`, `class-validator`, `jsonwebtoken` (mobile-bff) — test the full auth flow after any upgrade.
- `prisma`/`@prisma/client` — must be upgraded together (kept at the same version currently: `^5.22.0`); re-run `npx prisma generate` after upgrading.
- `next`/`react`/`react-dom` — currently on very recent major versions (Next 16, React 19); check the framework's own migration notes before upgrading further.

## Log Access (Current State)

```bash
docker compose logs -f backend    # or frontend / mobile-bff
```
This is the only log access mechanism today — logs are ephemeral (lost when a container is recreated). See [`known-limitations.md`](known-limitations.md) for the recommendation to add durable log collection before production.

## Housekeeping Recommendations

1. Wire up an automated database backup before any real user data accumulates (currently the single highest-priority maintenance gap).
2. Add a CI pipeline (see [`../08-devops/ci-cd.md`](../08-devops/ci-cd.md)) so dependency/security updates can be verified automatically rather than manually.
3. Periodically audit `admin_audit_log` for unexpected admin activity — no automated alerting exists on it today.
