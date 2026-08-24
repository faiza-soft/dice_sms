# 30 — Production Readiness Checklist

Source of truth: `docs/PRODUCTION_RELEASE_CHECKLIST.md`. Run through this in order before the first (and every) production deployment. Items marked **[BLOCKING]** must not be skipped; everything else is cross-referenced to its full detail elsewhere in this package rather than repeated in full.

## 30.1 Requirement & Scope Sign-Off

- [ ] The shipped MVP scope matches `01-project-overview-scope.md`'s in-scope feature list (REQ-A through REQ-K) — Client Dashboard, Admin Dashboard, Landing Page, core rental/wallet flow, legacy API.
- [ ] Anything descoped or deferred during build is recorded as Phase 2 (`01-project-overview-scope.md` "Out-of-Scope/Phase 2"), not silently dropped.

## 30.2 Security **[BLOCKING]**

Full detail in `14-security.md` §14.16. Minimum bar to deploy:
- [ ] CORS restricted to the real frontend origin — code-level fix already shipped (§14.6); confirm `CORS_ORIGIN` is actually set to the real domain at deploy time, not left unset (which would refuse to boot) or pointed at a placeholder.
- [ ] `JWT_SECRET` is a real, random, rotated value — identical between backend and frontend, never the `dev-secret-change-me` default (`19-environment-configuration.md`).
- [ ] `DATABASE_URL`, `NOWPAYMENTS_API_KEY`, `NOWPAYMENTS_IPN_SECRET`, `SMS_MAN_API_KEY`, `ADMIN_EMAILS` all set to real production values, sourced from a secret manager — not left as `.env.example` placeholders or docker-compose dev defaults (`19-environment-configuration.md` §19.4).

## 30.3 Database **[BLOCKING]**

- [ ] Production PostgreSQL instance provisioned, reachable only from the application's network (not publicly exposed).
- [ ] `npx prisma migrate deploy` run against it (not `migrate dev`).
- [ ] A backup taken **immediately before** running migrations (`21-backup-recovery.md`) — this is what you'd restore from if the migration itself goes wrong.
- [ ] The automated daily backup pipeline (`21-backup-recovery.md` §21.3) is live before, not after, real user data starts accumulating.

## 30.4 Infrastructure & Domain

- [ ] Production Dockerfiles exist and are what's actually deployed — the dev-mode Dockerfiles (`17-deployment.md` §17.2) must not reach production.
- [ ] Domain + DNS pointed at the production host.
- [ ] SSL/TLS certificate issued and auto-renewing.
- [ ] Reverse proxy routes `/` traffic to the frontend container and the API path(s) to the backend container, consistent with `NEXT_PUBLIC_API_URL`.
- [ ] Firewall allows only the necessary ports (443/80 in; DB/Redis/RabbitMQ **not** publicly reachable).

## 30.5 Application Connectivity Smoke Checks

- [ ] Frontend can reach the backend at both `CORE_API_URL` (server-side) and `NEXT_PUBLIC_API_URL` (browser-side) — these are deliberately different values (Docker-internal vs public); confirm both resolve correctly in the production topology.
- [ ] Backend can reach PostgreSQL, Redis, and RabbitMQ.
- [ ] `GET /health` (API-070) and the frontend's homepage both return `200` from the public domain. **Note**: `/health` does not verify dependency connectivity (§20.3, C-18) — a passing health check does not by itself prove database/Redis/RabbitMQ are reachable; verify those separately per the two bullets above.

## 30.6 Core Business Flows — Manual Smoke Test **[BLOCKING]**

Run against production immediately after deploy, using a real (or clearly-marked test) account:
- [ ] Sign up → receive session cookie → land on `/dashboard`.
- [ ] Log in with that account.
- [ ] Non-admin visiting `/admin` is redirected to `/dashboard` (RBAC still enforced — the frontend UX check per §10.4).
- [ ] Rent a number for a seeded/active service → status updates to `RECEIVED` with a code within the expected polling window → balance debited by exactly the service's price (BR-001, "no code, no charge").
- [ ] Wallet: initiate a deposit (confirm the NOWPayments payment address is returned — a real end-to-end crypto payment doesn't need to complete for a smoke test, but the API call must succeed).
- [ ] Admin: log in as an `ADMIN_EMAILS` account, confirm `/admin` overview loads real stats, confirm `/admin/users` and `/admin/services` are reachable and only reachable by this account.
- [ ] Legacy API: `getBalance` and `getNumber` against `/stubs/handler_api.php` with a freshly generated API key.

## 30.7 Payments

- [ ] `NOWPAYMENTS_IPN_URL` points at the real public webhook URL (`https://<domain>/wallet/deposit/webhook`) — cannot be `localhost` in production (`19-environment-configuration.md`).
- [ ] A real (small-value) end-to-end crypto deposit has been tested at least once against production before announcing launch, not just the API-level smoke test in §30.6.

## 30.8 Monitoring & Alerting

- [ ] Application logs are being collected somewhere durable — not just `docker compose logs`, which is lost on container recreation (`20-logging-monitoring.md` §20.2, §20.5 recommendation).
- [ ] Basic uptime monitoring on the public domain and `/health` endpoint.
- [ ] Someone is actually watching the first 24-48 hours of logs/alerts after launch, not just automated monitoring with no human attached.

## 30.9 Rollback Readiness

- [ ] The previous release's Docker image tags are still available to redeploy (`18-cicd.md` §18.5).
- [ ] The pre-migration backup from §30.3 is confirmed restorable (not just "taken") — see the restore-drill process in `21-backup-recovery.md` §21.5.

## 30.10 Testing Coverage Bar

- [ ] The 21 existing unit tests (`15-testing.md` §15.2) still pass against the release build.
- [ ] The remaining priority-3/4/5 coverage (`AuthService`, `AdminUsersService`/`AdminServicesService`, guards — `15-testing.md` §15.3) is at least tracked as a known gap, not forgotten, if not yet closed by first launch.

## 30.11 Post-Deploy

- [ ] Re-run the §30.6 smoke test against the live public domain (not just internally) after DNS/SSL is fully live.
- [ ] Announce/launch only after §30.6 and §30.7 both pass cleanly.

## 30.12 Outstanding Clarifications That Should Be Resolved Before Launch

The following clarification points, raised across this documentation package, represent business or scope decisions this checklist cannot resolve on its own — confirm each is either resolved or consciously accepted as an open risk before launch: C-09 (pagination), C-10 (email verification/password reset), C-11 (refresh-token model), C-12 (CSRF), C-15/C-16 (provider retry, deposit reconciliation), C-17 (notification scope), C-25/C-26 (hosting target, zero-downtime requirement).

---

*Cross-references: `14-security.md`, `21-backup-recovery.md`, `18-cicd.md`, `15-testing.md`, `20-logging-monitoring.md`, `17-deployment.md`.*
