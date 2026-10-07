# 19 — Environment Configuration Documentation

Source of truth: `.env.example` (root) and `docker-compose.yml`. This document is the full variable inventory; no value here should be treated as a real production secret — all production values must be replaced (§14.11, §30).

## 19.1 Full Environment Variable Inventory

| Variable | Consumed by | Local dev value (docker-compose) | Production requirement |
|---|---|---|---|
| `DATABASE_URL` | backend | `postgresql://dicesms:odosms_dev_password@postgres:5432/dicesms` | Real Postgres connection string, real credentials, network-restricted (`17-deployment.md`) |
| `RABBITMQ_URL` | backend, mobile-bff | `amqp://guest:guest@rabbitmq:5672` | Real RabbitMQ connection string, not the `guest:guest` default |
| `REDIS_URL` | backend | `redis://redis:6379` | Real Redis connection string |
| `JWT_SECRET` | backend, frontend | `dev-secret-change-me` | Real random value (`openssl rand -hex 32`) — **must be byte-identical between backend and frontend**, since the frontend's `proxy.ts` verifies the same JWT the backend issues (§10.4). Never the dev default. |
| `ADMIN_EMAILS` | backend | `admin@odosms.local` | Comma-separated real admin emails — bootstraps the `admin` role at login (BR-060) |
| `CORS_ORIGIN` | backend | `http://localhost:3001` | Comma-separated real frontend origin(s) — **boot fails without this set when `NODE_ENV=production`** (§14.6) |
| `PORT` | backend (`3000`), mobile-bff (`4001`) | as shown | Typically unchanged unless the deploy target requires a different bind port |
| `PROVIDER_MODE` | backend | `mock` (`MockProviderAdapter`, no real API calls) | `live` (routes through `ProviderRouterService` to real adapters) |
| `SMS_MAN_API_KEY` | backend (`SmsManAdapter`) | blank | Real SMS-Man API token |
| `SMS_MAN_COUNTRY_ID` | backend | `12` | Confirm correct country id for the target market |
| `FIVESIM_API_KEY`, `GRIZZLYSMS_API_KEY` | — | blank | **Reserved, no adapter implementation consumes these yet** (`23-third-party-integration.md` §23.1) — setting them currently has no effect |
| `NOWPAYMENTS_API_KEY` | backend | blank | Real NOWPayments API key |
| `NOWPAYMENTS_IPN_SECRET` | backend | blank | Real IPN secret — this is the HMAC key verifying webhook authenticity (§14.12); a blank/weak value here is a critical production blocker |
| `NOWPAYMENTS_IPN_URL` | backend (passed to the gateway when creating a payment) | placeholder | Must be a real, internet-reachable HTTPS URL — `localhost` does not work even in dev, since NOWPayments calls this from the public internet |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | backend (`mail.service.ts`) | blank | A real Resend API key + a from-address on a domain verified in your Resend account — password reset and verification emails work today, over Resend's REST API; blank falls back to logging the email instead of sending it |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | — | blank | **Reserved — `pushConsumer.ts` does not yet call FCM** (§24.1) — setting these has no effect until the push-send is implemented |
| `NEXT_PUBLIC_API_URL` | frontend (browser-side) | `http://localhost:3000` | Real public backend URL, reachable directly from the end user's browser |
| `CORE_API_URL` | frontend (server-side), mobile-bff | `http://backend:3000` (Docker network name) | Real backend URL reachable from wherever the frontend/mobile-bff process actually runs |

## 19.2 Variables That Are Currently No-Ops (explicit callout)

A few variables exist in `.env.example` with no corresponding code path yet: `FIVESIM_API_KEY`, `GRIZZLYSMS_API_KEY`, and the three `FIREBASE_*` variables. They are documented here for forward-compatibility (the env-var name is already reserved so a future implementation doesn't need a naming decision), not because setting them today changes any behavior. **This is stated explicitly to avoid a false assumption that configuring them enables a working feature.** (`RESEND_API_KEY`/`RESEND_FROM_EMAIL` used to be listed here as the stale `POSTMARK_API_KEY` placeholder — that's now fixed above; they're real, working variables, not reserved ones.)

## 19.3 Per-Environment Summary

| Environment | `NODE_ENV` | Config source | Status |
|---|---|---|---|
| Local dev | unset (defaults apply) | `docker-compose.yml` inline `environment:` blocks | Working |
| Staging | `production` (recommended, to exercise the same boot-time checks as production) | Not yet provisioned | **Not provisioned** (`17-deployment.md`) |
| Production | `production` | Not yet provisioned — real secret manager required, never `docker-compose.yml`'s inline dev values | **Not provisioned** |

## 19.4 Secret-Handling Rule (restated from §14.11)

No file in this repository ever contains a real secret — `.env` is gitignored, `.env.example` ships placeholders only. Before any production deploy, every dev-default value in this document's table (`dev-secret-change-me`, `odosms_dev_password`, `guest:guest`) must be replaced — this is tracked as a blocking checklist item in `30-production-readiness-checklist.md`.
