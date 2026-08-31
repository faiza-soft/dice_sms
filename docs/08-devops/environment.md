# Environment Variables Reference

Actual variable names, sourced from what the code reads (`process.env.*`) — cross-checked against `.env.example`. Never put real secrets in this document or in `.env.example`; use `<REDACTED>`.

## Backend (`apps/backend`)

| Variable | Required | Purpose | Example |
|---|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string | `postgresql://odosms:<REDACTED>@postgres:5432/odosms` |
| `RABBITMQ_URL` | Yes | Domain event broker | `amqp://guest:guest@rabbitmq:5672` |
| `REDIS_URL` | Yes | BullMQ job storage | `redis://redis:6379` |
| `JWT_SECRET` | Yes | Session signing key — **must match the frontend and mobile-bff exactly** | `<REDACTED>` (generate with `openssl rand -hex 32`) |
| `ADMIN_EMAILS` | No | Comma-separated break-glass admin bootstrap | `admin@example.com` |
| `GOOGLE_CLIENT_ID` | No | Google OAuth audience; hides the Sign-In button on the frontend if unset | `<REDACTED>.apps.googleusercontent.com` |
| `CORS_ORIGIN` | Yes in production | Comma-separated allowed frontend origins — **app refuses to boot in production without this** | `https://app.example.com` |
| `PROVIDER_MODE` | Yes | `mock` \| `live` (SMS-Man) \| `tellabot` | `mock` |
| `SMS_MAN_API_KEY` | Only if `PROVIDER_MODE=live` | Wholesale provider key | `<REDACTED>` |
| `SMS_MAN_COUNTRY_ID` | No | Numeric country code for SMS-Man | `12` |
| `TELLABOT_USER`, `TELLABOT_API_KEY` | Only if `PROVIDER_MODE=tellabot` | Secondary provider credentials | `<REDACTED>` |
| `NOWPAYMENTS_API_KEY` | For real deposits | Payment gateway key | `<REDACTED>` |
| `NOWPAYMENTS_IPN_SECRET` | For real deposits | Webhook HMAC secret | `<REDACTED>` |
| `NOWPAYMENTS_IPN_URL` | For real deposits | Public URL the gateway POSTs to — must be internet-reachable | `https://api.example.com/wallet/deposit/webhook` |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | No — falls back to logging the email | Transactional email (Gmail SMTP) | `<REDACTED>` |
| `PORT` | No, default 3000 | Backend listen port | `3000` |
| `NODE_ENV` | No | Enables production-only checks (CORS, `JWT_SECRET` default rejection) | `production` |

## Frontend (`apps/frontend`)

| Variable | Required | Purpose |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | Yes | Browser-reachable backend URL (public reads) |
| `CORE_API_URL` | Yes | Server-side (Docker-internal) backend URL — different from the above by design |
| `JWT_SECRET` | Yes | Must be identical to the backend's, for `proxy.ts`'s edge verification |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | No | Same value as the backend's `GOOGLE_CLIENT_ID` |
| `NEXT_PUBLIC_SITE_URL` | No, defaults to `https://dicesms.com` | Canonical site URL used in metadata, `robots.ts`, and `sitemap.ts` |

## Mobile BFF (`apps/mobile-bff`)

| Variable | Required | Purpose |
|---|---|---|
| `CORE_API_URL` | Yes, default `http://backend:3000` | Backend it proxies to |
| `JWT_SECRET` | Yes | Same shared secret |
| `RABBITMQ_URL` | Yes | Consumes `sms.received` for push |
| `PORT` | No, default 4001 | |
| `MIN_APP_VERSION` | No, default `1.0.0` | App-version gating middleware |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | For push delivery | FCM credentials |

## Known Discrepancy

`.env.example` lists `FIVESIM_API_KEY`/`GRIZZLYSMS_API_KEY` for providers that have no adapter code — these are placeholders for an unimplemented future integration, not currently-usable variables. (The `POSTMARK_API_KEY` vs. Gmail-SMTP discrepancy that used to be documented here is fixed — `.env.example`'s "Email" section now correctly lists `GMAIL_USER`/`GMAIL_APP_PASSWORD`, matching what `mail.service.ts` actually reads.)
