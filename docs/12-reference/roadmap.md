# Future Roadmap

Based on the actual architecture and the gaps identified through direct code inspection — these are **recommendations**, not committed plans. See [`../01-overview/scope.md`](../01-overview/scope.md) for what's formally in/out of scope today.

## Short-Term (fixes to already-built, currently-broken/unreachable functionality)

1. **Enable P2P transfer** — add a self-service or admin toggle for `transfersEnabled`; the backend logic is already complete and tested. (See [`../11-maintenance/known-limitations.md`](../11-maintenance/known-limitations.md).)
2. **Real transactional email** — replace/supplement the Gmail SMTP fallback with a real provider before password reset needs to work for real users at any volume.
3. **Database backups** — automate before real funds accumulate. Currently the single highest-risk gap.
4. **CI pipeline** — wire the existing 36-test suite + lint + build into a pull-request check. Low effort, meaningful regression protection.
5. **Fix the stale `.env.example` reference** (`POSTMARK_API_KEY` vs. the actual Gmail-based implementation) — small, prevents new-developer confusion.

## Medium-Term (real, scoped features)

6. **Long-Term Rental** — a billing cron for `autoRenew`-flagged rentals, plus the UI to create one. The schema is already ready for it.
7. **A second live provider, activated** — `tellabot` already has adapter code and its own unit test; enabling it for real would let the existing failover architecture actually be exercised in production, not just in a test suite.
8. **Dedicated auth-endpoint rate limiting** — tighter limits on `/auth/login`, `/auth/signup`, `/wallet/transfer` specifically, beyond the current global limit.
9. **Broader test coverage** — `AuthService`, the admin mutation services, and a first end-to-end smoke test.
10. **Card payment integration** — a real business decision (compliance/chargeback exposure), not just a technical addition — decide deliberately rather than defaulting into it.

## Long-Term (bigger scope, deferred by design)

11. **Native mobile app** — the backend-for-frontend and push pipeline are already built and would need almost no backend change to support a real React Native client.
12. **Outbound webhook delivery** — for users who want to be notified of a received code without polling; the `Webhook` data model already exists.
13. **Automated fraud/risk detection** — pattern-based flags (multi-accounting, referral abuse, unusual rental velocity) layered on top of existing `Rental`/`Transaction`/`User` data — the admin page shell (`/admin/fraud`) already exists to receive this.
14. **Multi-provider live failover as standard operating practice**, not just an available architecture.
15. **Formal KPI/success-metric definition** — no target margin, growth rate, or rental-success-rate target is defined anywhere today (see [`../01-overview/business-requirements.md`](../01-overview/business-requirements.md)); worth defining once there's real usage data to set realistic targets against.

## Explicitly Not Recommended Without a Clear Business Case

- API versioning (`/v1/`) — reasonable pre-1.0 to defer; revisit once the API has real external integrators depending on it.
- A general-purpose cache layer — nothing observed in this codebase currently indicates a read-performance problem that would justify one.
