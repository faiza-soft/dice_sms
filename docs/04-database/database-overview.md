# Database Overview

- **Engine:** PostgreSQL (version **Requires confirmation** — no longer pinned by a local `postgres:16-alpine` container; see Hosting below).
- **Hosting (as of 2026-09-22):** No environment runs its own local Postgres container — `docker-compose.yml` (dev) and `docker-compose.prod.yml` both had their `postgres` service, its volume, and `depends_on: postgres` entries removed. Every environment connects to one shared external Postgres server via `DATABASE_URL` (read from the gitignored `.env`; `docker-compose.prod.yml` requires it via `${DATABASE_URL:?DATABASE_URL must be set ...}` and refuses to start without it). That server hosts two separate databases: `dicesms` (production) and `dicesms_local` (local development — a template copy of `dicesms` taken at migration time, diverging independently since).
- **Access:** Exclusively through Prisma ORM (`@prisma/client` `^5.22.0`) — no raw SQL string concatenation exists anywhere in the codebase, so classic SQL injection is structurally not possible in the current code.
- **Schema source of truth:** `apps/backend/prisma/schema.prisma`.
- **Tables:** 21 models, mapped with explicit `@@map(...)` to `snake_case` table names.
- **Money:** every monetary field is an `Int` counted in **cents** (e.g. `balanceCents`, `costCents`) — never a float, to avoid rounding bugs.
- **Primary keys:** every table uses a `String @id @default(uuid())`, except the two intentional singleton-row tables (`AnnouncementBanner`, `SiteSetting`), which use a fixed string PK (`"singleton"`) instead.

## Table Inventory

| Table | Purpose |
|---|---|
| `users` | Accounts — auth, balance, role, 2FA, referral code |
| `services` | The rentable service catalog and retail pricing |
| `provider_accounts` | Wholesale SMS supplier accounts |
| `provider_service_map` | Per-service wholesale cost, per provider |
| `rentals` | Every number rental and its lifecycle |
| `sms_codes` | Codes received against a rental |
| `transactions` | The append-only balance ledger |
| `referrals` | Referrer↔referred relationships and lifetime earnings |
| `webhooks` | User-configured webhook URLs — **model exists, no delivery logic uses it** |
| `push_devices` | Registered mobile push tokens — **model exists, nothing writes to it yet** |
| `pending_deposits` | In-flight crypto deposits awaiting gateway confirmation |
| `faq_items`, `features`, `blog_posts`, `static_pages` | CMS content |
| `announcement_banner`, `site_settings` | Singleton site-wide settings rows |
| `password_reset_tokens`, `email_verification_tokens` | Single-use, time-limited tokens |
| `admin_audit_log` | Record of every sensitive admin action |
| `service_suggestions` | Public "suggest a service" submissions |

See [`schema.md`](schema.md) for full column-level detail and [`relationships.md`](relationships.md) for the ER diagram.
