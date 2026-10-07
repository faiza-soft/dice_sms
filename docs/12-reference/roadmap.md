# Future Roadmap

Based on the actual architecture and the gaps identified through direct code inspection — these are **recommendations**, not committed plans. See [`../01-overview/scope.md`](../01-overview/scope.md) for what's formally in/out of scope today.

## Short-Term (fixes to already-built, currently-broken/unreachable functionality)

1. ~~**Real transactional email**~~ — `MailService` now tries Postmark first, falling back to Resend then the dev-log line (see [known-limitations.md](../11-maintenance/known-limitations.md)). Needs a real Postmark or Resend account + verified sender before it actually sends anything.
2. **Database backups** — dump/restore mechanism now exists and is tested (`scripts/backup-db.sh`/`restore-db.sh`), but still not scheduled or copied offsite — both depend on a hosting decision not yet made. Still the single highest-risk gap until that happens.
3. ~~**CI pipeline**~~ — `.github/workflows/ci.yml` now runs typecheck + lint + test (backend) and typecheck + lint + build (frontend) on every pull request.

## Medium-Term (real, scoped features)

5. **A second live provider, activated** — `tellabot` already has adapter code and its own unit test; enabling it for real would let the existing failover architecture actually be exercised in production, not just in a test suite.
6. ~~**Broader test coverage**~~ — `AuthService`, `AdminUsersService`/`AdminServicesService`, and the auth guards all now have unit tests (see `docs/TESTING_STRATEGY.md`); a full manual smoke test of the running stack (signup → rent → wallet → admin) has also been run and passed, though it isn't yet automated as a repeatable end-to-end test.
7. **Card payment integration** — a real business decision (compliance/chargeback exposure), not just a technical addition — decide deliberately rather than defaulting into it.

## Long-Term (bigger scope, deferred by design)

8. **Native mobile app** — the backend-for-frontend and push pipeline are already built and would need almost no backend change to support a real React Native client.
9. **Multi-provider live failover as standard operating practice**, not just an available architecture.
10. **Formal KPI/success-metric definition** — no target margin, growth rate, or rental-success-rate target is defined anywhere today (see [`../01-overview/business-requirements.md`](../01-overview/business-requirements.md)); worth defining once there's real usage data to set realistic targets against.
11. **Device-fingerprint fraud detection** — `FraudDetectionCron` (built — see [Known Limitations](../11-maintenance/known-limitations.md)) now covers shared-signup-IP, rental-velocity, and referral-velocity (a same-IP-independent ring-abuse signal); chargeback/dispute patterns and any behavioral signal beyond IP/rental/referral count are still open.

## Explicitly Not Recommended Without a Clear Business Case

- API versioning (`/v1/`) — reasonable pre-1.0 to defer; revisit once the API has real external integrators depending on it.
- A general-purpose cache layer — nothing observed in this codebase currently indicates a read-performance problem that would justify one.
