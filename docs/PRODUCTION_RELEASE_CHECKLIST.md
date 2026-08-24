# odoSMS — Production Release Checklist

Run through this in order before the first (and every) production deployment. Items marked **[BLOCKING]** must not be skipped — everything else marked from earlier docs is cross-referenced, not repeated in full.

## 1. Requirement & scope sign-off
- [ ] The 2-week MVP scope actually shipped matches `docs/PROJECT_PLAN.md`'s "2-Week MVP Launch Plan" — Client Dashboard, Admin Dashboard, Landing Page, core rental/wallet flow, legacy API.
- [ ] Anything descoped or deferred during build is recorded in the relevant plan doc (`REQUIREMENTS.md`, `DASHBOARD_PLAN.md`, `WEBSITE_PLAN.md`) as Phase 2, not silently dropped.

## 2. Security **[BLOCKING]**
Full detail in `SECURITY_REQUIREMENTS.md` §Action items. Minimum bar to deploy:
- [ ] CORS restricted to the real frontend origin — `app.enableCors()` with no options must not reach production.
- [ ] `JWT_SECRET` is a real, random, rotated value — identical between the backend and frontend (`proxy.ts`/`.env`) but never the `dev-secret-change-me` default.
- [ ] `DATABASE_URL`, `NOWPAYMENTS_API_KEY`, `NOWPAYMENTS_IPN_SECRET`, `SMS_MAN_API_KEY`, `ADMIN_EMAILS` all set to real production values, sourced from a secret manager — not left as `.env.example` placeholders or docker-compose dev defaults.

## 3. Database **[BLOCKING]**
- [ ] Production PostgreSQL instance provisioned, reachable only from the application's network (not publicly exposed).
- [ ] `npx prisma migrate deploy` run against it (not `migrate dev`).
- [ ] A backup taken **immediately before** running migrations (`BACKUP_DISASTER_RECOVERY.md`) — this is the one you'd restore from if the migration itself goes wrong.
- [ ] The automated daily backup pipeline (`BACKUP_DISASTER_RECOVERY.md` §3) is live before, not after, real user data starts accumulating.

## 4. Infrastructure & domain
- [ ] Domain + DNS pointed at the production host.
- [ ] SSL/TLS certificate issued and auto-renewing (e.g. Let's Encrypt behind whatever reverse proxy is chosen).
- [ ] Reverse proxy routes `/` traffic to the frontend container and the API path(s) to the backend container, matching whatever public API domain structure is chosen (e.g. `api.odosms.com` vs a shared domain with a path prefix — decide and keep consistent with `NEXT_PUBLIC_API_URL`).
- [ ] Firewall allows only the necessary ports (443/80 in, DB/Redis/RabbitMQ **not** publicly reachable).

## 5. Application connectivity smoke checks
- [ ] Frontend can reach the backend at the configured `CORE_API_URL` (server-side) and `NEXT_PUBLIC_API_URL` (browser-side) — these are deliberately different values (Docker-internal vs public), confirm both resolve correctly in the production topology.
- [ ] Backend can reach PostgreSQL, Redis, and RabbitMQ.
- [ ] `GET /health` (backend) and the frontend's homepage both return 200 from the public domain.

## 6. Core business flows — manual smoke test **[BLOCKING]**
Run these against production immediately after deploy, using a real (or clearly-marked test) account:
- [ ] Sign up → receive session cookie → land on `/dashboard`.
- [ ] Log in with that account.
- [ ] Non-admin visiting `/admin` is redirected to `/dashboard` (RBAC still enforced).
- [ ] Rent a number for a seeded/active service → status updates to `RECEIVED` with a code within the expected polling window → balance debited by exactly the service's price.
- [ ] Wallet: initiate a deposit (confirm the NOWPayments payment address is returned — a real end-to-end crypto payment doesn't need to be completed for a smoke test, but the API call must succeed).
- [ ] Admin: log in as an `ADMIN_EMAILS` account, confirm `/admin` overview loads real stats, confirm `/admin/users` and `/admin/services` are reachable and only reachable by this account.
- [ ] Legacy API: `getBalance` and `getNumber` against `/stubs/handler_api.php` with a freshly generated API key.

## 7. Payments
- [ ] `NOWPAYMENTS_IPN_URL` points at the real public webhook URL (`https://<domain>/wallet/deposit/webhook`) — this cannot be `localhost` in production (`.env.example`'s comment on this var).
- [ ] A real (small-value) end-to-end crypto deposit has been tested at least once against production before announcing launch, not just the API-level smoke test in §6.

## 8. Monitoring & alerting
- [ ] Application logs are being collected somewhere durable (not just `docker compose logs`, which is lost on container recreation).
- [ ] Basic uptime monitoring on the public domain and `/health` endpoint.
- [ ] Someone is actually watching the first 24-48 hours of logs/alerts after launch, not just automated monitoring with no human attached.

## 9. Rollback readiness
- [ ] The previous release's Docker image tags are still available to redeploy (`CICD_SPECIFICATION.md` §5).
- [ ] The pre-migration backup from §3 is confirmed restorable (not just "taken").

## 10. Post-deploy
- [ ] Re-run the §6 smoke test against the live public domain (not just internally) after DNS/SSL is fully live.
- [ ] Announce/launch only after §6 and §7 both pass cleanly.

---

*Cross-references: `SECURITY_REQUIREMENTS.md`, `BACKUP_DISASTER_RECOVERY.md`, `CICD_SPECIFICATION.md`, `TESTING_STRATEGY.md`.*
