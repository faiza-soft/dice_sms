# Troubleshooting Guide

## Database Connection Failures

**Problem:** Backend fails to start, or logs Prisma connection errors.
**Cause:** `DATABASE_URL` wrong, or Postgres not yet healthy.
**Solution:** In Docker Compose, `backend` already waits on `postgres`'s healthcheck (`depends_on: condition: service_healthy`) — a connection error usually means the URL itself is wrong, not a timing race. Check `docker compose exec backend env | grep DATABASE_URL` matches the running Postgres container's actual user/password/db name.
**Verification:** `docker compose exec postgres pg_isready -U odosms` should return `accepting connections`.

## Migration Failure

**Problem:** `npx prisma migrate dev`/`deploy` errors.
**Cause:** A schema conflict, or (in production) an attempt to run `migrate dev` instead of `migrate deploy`.
**Solution:** Always use `migrate deploy` outside local dev — it never prompts and never resets data, unlike `migrate dev`. If a migration is genuinely broken, restore the pre-migration backup (see [`../08-devops/backup-recovery.md`](../08-devops/backup-recovery.md) — **note: no automated backup exists yet**, so this is currently a real risk, not a documented safety net).
**Verification:** `npx prisma migrate status`.

## Login / "Stuck Loading" After a Session-Related Change

**Problem:** A user is stuck on a loading state, or protected pages half-load, after a `tokenVersion`-affecting change (logout elsewhere, password reset).
**Cause:** The frontend's edge middleware (`proxy.ts`) only checks the JWT's signature (via `jose`), not its `tokenVersion` against the database — a stale-but-signature-valid cookie passes the edge check and lets the page shell render, but every real backend API call then 401s because the backend's `JwtStrategy` does check `tokenVersion`.
**Solution:** Log out and log back in (or clear the `odosms_token` cookie) to get a fresh token.
**Verification:** `GET /auth/me` with the stale cookie returns `401`.

## CORS Errors

**Problem:** Browser console shows a CORS rejection calling the backend.
**Cause:** `CORS_ORIGIN` doesn't include the frontend's actual origin, or (in production) is unset entirely — in which case the backend refuses to boot rather than silently allowing everything.
**Solution:** Set `CORS_ORIGIN` to a comma-separated list including the exact scheme+host+port of the frontend.
**Verification:** Response headers should include `Access-Control-Allow-Origin` matching the request's `Origin`.

## Build Failure (Frontend)

**Problem:** `next build` fails referencing a stale route.
**Cause:** Next.js's generated route-type-validator file (`.next/dev/types/validator.ts`) can reference a page that was since deleted.
**Solution:** `docker compose exec frontend rm -rf .next && docker compose restart frontend`.

## Docker Issues

**Problem:** A container won't start, or dependencies seem stale after a `package.json` change.
**Solution:** `docker compose build <service>` to rebuild the image, then `docker compose up -d`. Named `*_node_modules` volumes mean a plain restart does **not** pick up a new dependency — a rebuild is required.

## Environment Variable Issues

**Problem:** A feature silently behaves as if unconfigured (e.g. Google Sign-In button doesn't render, email isn't actually sent).
**Cause:** This is often **by design**, not a bug — several features degrade gracefully when their env vars are unset: Google Sign-In hides itself without `GOOGLE_CLIENT_ID`; email falls back to logging instead of sending without `POSTMARK_SERVER_TOKEN`/`POSTMARK_FROM_EMAIL` or `RESEND_API_KEY`/`RESEND_FROM_EMAIL`; RabbitMQ-dependent events are dropped (logged, not thrown) if the broker is unreachable.
**Verification:** Check the backend's boot logs for a warning matching the feature — each of these degradations logs clearly when it happens.

## Payment (Deposit) Issues

**Problem:** A deposit never confirms.
**Cause:** Either the real crypto payment hasn't confirmed on-chain yet (expected, gateway-side), `NOWPAYMENTS_IPN_URL` isn't a real reachable HTTPS URL (webhook never arrives), or the signature check is failing (misconfigured `NOWPAYMENTS_IPN_SECRET`).
**Solution:** Check `PendingDeposit.status` in the database directly; check backend logs for a webhook-signature rejection.

## Email Not Sending

**Problem:** Password-reset/verification emails never arrive.
**Cause:** Neither `POSTMARK_SERVER_TOKEN`/`POSTMARK_FROM_EMAIL` nor `RESEND_API_KEY`/`RESEND_FROM_EMAIL` is set — the system is deliberately falling back to logging the email content instead of sending it (see `MailService`).
**Solution:** Configure a real Postmark account (verified Sender Signature/domain) or a real Resend account (verified sending domain) and its API key, or check the backend logs for the `[mail:dev-fallback]` line, which contains the full email content for local testing.

## Deployment Issues

See [`../08-devops/deployment.md`](../08-devops/deployment.md) — most deployment failures trace back to `NEXT_PUBLIC_API_URL` vs `CORE_API_URL` being swapped, or a dev-default secret still being in place (the backend refuses to boot in production for the `JWT_SECRET`/`CORS_ORIGIN` cases specifically, by design, to surface this loudly).
