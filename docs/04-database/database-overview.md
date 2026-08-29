# Database Overview

- **Engine:** PostgreSQL 16 (`postgres:16-alpine` in local Docker; production version **Requires confirmation**).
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
