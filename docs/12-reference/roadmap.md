# Future Roadmap

Based on the actual architecture and the gaps identified through direct code inspection — these are **recommendations**, not committed plans. See [`../01-overview/scope.md`](../01-overview/scope.md) for what's formally in/out of scope today.

## Short-Term (fixes to already-built, currently-broken/unreachable functionality)

1. **Real transactional email** — replace/supplement the Gmail SMTP fallback with a real provider before password reset needs to work for real users at any volume.
2. **Database backups** — automate before real funds accumulate. Currently the single highest-risk gap.
3. **CI pipeline** — wire the existing 36-test suite + lint + build into a pull-request check. Low effort, meaningful regression protection.
4. **Fix the stale `.env.example` reference** (`POSTMARK_API_KEY` vs. the actual Gmail-based implementation) — small, prevents new-developer confusion.

## Medium-Term (real, scoped features)

5. **A second live provider, activated** — `tellabot` already has adapter code and its own unit test; enabling it for real would let the existing failover architecture actually be exercised in production, not just in a test suite.
6. **Broader test coverage** — `AuthService`, the admin mutation services, and a first end-to-end smoke test.
7. **Card payment integration** — a real business decision (compliance/chargeback exposure), not just a technical addition — decide deliberately rather than defaulting into it.

## Long-Term (bigger scope, deferred by design)

8. **Native mobile app** — the backend-for-frontend and push pipeline are already built and would need almost no backend change to support a real React Native client.
9. **Automated fraud/risk detection** — pattern-based flags (multi-accounting, unusual rental velocity) layered on top of existing `Rental`/`Transaction`/`User` data — the admin page shell (`/admin/fraud`) already exists to receive this. (Self-referral specifically is now guarded at signup — see [Known Limitations](../11-maintenance/known-limitations.md) — this item is the broader pattern-detection layer beyond that one check.)
10. **Multi-provider live failover as standard operating practice**, not just an available architecture.
11. **Formal KPI/success-metric definition** — no target margin, growth rate, or rental-success-rate target is defined anywhere today (see [`../01-overview/business-requirements.md`](../01-overview/business-requirements.md)); worth defining once there's real usage data to set realistic targets against.

## Explicitly Not Recommended Without a Clear Business Case

- API versioning (`/v1/`) — reasonable pre-1.0 to defer; revisit once the API has real external integrators depending on it.
- A general-purpose cache layer — nothing observed in this codebase currently indicates a read-performance problem that would justify one.
