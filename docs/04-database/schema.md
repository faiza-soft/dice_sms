# Database Schema

Column-level detail for every table, taken directly from `apps/backend/prisma/schema.prisma`. `?` after a type = nullable. Default values shown where declared.

## `users`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| email | string, **unique** | |
| passwordHash | string | argon2 |
| avatarUrl | string? | Cloudinary `secure_url`; the image itself lives on Cloudinary, not here |
| fullName | string? | |
| backupPhone | string? | |
| balanceCents | int, default 0 | kept in sync with `transactions` inside the same DB transaction on every balance-changing operation |
| apiKeyHash | string?, **unique** | sha256 hash; raw key never stored |
| rentalLimit | int, default 20 | admin-adjustable |
| referralCode | string, **unique** | 8 uppercase hex chars, generated in application code (`generateReferralCode()`), not a DB default |
| referredById | string? → `users.id` | self-relation |
| transfersEnabled | bool, default false | self-service opt-in (Profile page) or admin-set |
| newIpConfirmation | bool, default true | |
| signupIp | string? | client IP at signup (from the frontend's `X-Client-IP` header); powers the self-referral guard in `signup()` |
| isBanned | bool, default false | also set by soft-delete (see `deletedAt`) |
| role | enum `Role` (`user`/`staff`/`admin`), default `user` | `ADMIN_EMAILS` env var is a permanent break-glass fallback on top of this |
| tokenVersion | int, default 0 | bumped on logout/reset/2FA-toggle/soft-delete — invalidates prior JWTs |
| emailVerifiedAt | datetime? | |
| twoFactorEnabled | bool, default false | email-delivered 2FA (see `two_factor_codes`) — no persistent secret stored here |
| deletedAt | datetime? | soft-delete marker; email is tombstoned (`deleted_<id>_<original email>`) on delete, never removed |
| createdAt / updatedAt | datetime | |

## `services`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| name | string | |
| code | string, **unique** | |
| category | string, default `"Other"` | free-text, admin-editable — not a fixed enum/lookup table, same pattern as `blog_posts.category` |
| basePriceCents | int | retail price |
| ltrDailyPriceCents | int? | daily long-term-rental price — read by `LtrBillingCron`; unset/0 means this service doesn't offer LTR |
| multipleSms | bool, default false | |
| rentMinutes | int, default 7 | |
| isActive | bool, default true | |
| createdAt | datetime | |

## `service_bookmarks`

A user's saved/starred services (`GET/POST/DELETE /bookmarks`) — no content of its own, just the join.

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| userId | uuid → `users.id` | |
| serviceId | uuid → `services.id` | |
| createdAt | datetime | |
| — | unique (userId, serviceId) | a service can only be bookmarked once per user |
| — | index (userId) | |

## `provider_accounts`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| providerName | string, **unique** | one row per coded adapter (`mock`/`sms-man`/`tellabot`/`getatext`) |
| apiKeyEncrypted | string? | AES-256-GCM ciphertext; `null` falls back to the matching server env var |
| apiUsernameEncrypted | string? | only Tell A Bot's paired "user" value uses this |
| liveBalanceCents | int, default 0 | synced from the real provider's own balance via the admin "Verify" health check |
| isActive | bool, default true | drives real routing (`ProviderRouterService.getAvailable()`), not just a display toggle |
| healthStatus | enum `ProviderHealthStatus` (`unknown`/`healthy`/`degraded`/`down`), default `unknown` | only ever written by the admin-triggered "Verify" check — stays `unknown` forever otherwise |
| createdAt | datetime | routing order is newest-active-first (`orderBy: createdAt desc`) — no separate priority column |

## `provider_service_map`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| serviceId | uuid → `services.id` | |
| providerAccountId | uuid → `provider_accounts.id` | |
| providerServiceCode | string | the provider's own code for this service |
| providerCostCents | int | wholesale cost — never shown to end users |
| — | **unique** (serviceId, providerAccountId) | |

## `rentals`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| userId | uuid → `users.id` | |
| serviceId | uuid → `services.id` | |
| providerAccountId | uuid → `provider_accounts.id` | |
| providerActivationId | string | the provider's own rental/activation id |
| phoneNumber | string | |
| status | enum `RentalStatus` (`WAITING`/`RECEIVED`/`CANCELLED`/`EXPIRED`/`FINISHED`), default `WAITING` | |
| costCents | int | snapshot of the price actually charged — deliberately not re-derived from `services.basePriceCents`, which can change later |
| areaCode | string? | |
| carrier | string? | |
| isLtr | bool, default false | billed daily by `LtrBillingCron`, not charged once at creation |
| autoRenew | bool, default false | read by `LtrBillingCron` to decide renew-vs-lapse |
| refundedAt | datetime? | guards against double-refunding (`AdminPaymentsService.refundRental`) |
| expiresAt | datetime | |
| createdAt | datetime | |
| — | **unique** (providerAccountId, providerActivationId) | |
| — | index (userId, status) | |
| — | index (serviceId) | |
| — | index (isLtr, status, expiresAt) | covers `LtrBillingCron`'s exact where clause |
| — | index (createdAt) | covers `FraudDetectionCron`'s rental-velocity groupBy |

## `sms_codes`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| rentalId | uuid → `rentals.id` | |
| code | string | |
| fullText | string? | |
| receivedAt | datetime | |
| — | index (rentalId) | hit on every rental fetch |

## `transactions`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| userId | uuid → `users.id` | |
| type | enum `TransactionType` (`DEPOSIT`/`TRANSFER_IN`/`TRANSFER_OUT`/`RENTAL_CHARGE`/`RENTAL_REFUND`/`REFERRAL_COMMISSION`/`ADMIN_ADJUSTMENT`) | |
| amountCents | int | signed — negative for a charge |
| balanceAfterCents | int | snapshot, not recomputed — the running-ledger pattern, same tradeoff as `users.balanceCents` itself |
| meta | json? | shape varies by type (`service`, `rentalId`, `toEmail`, `fromEmail`, `adminId`, ...) |
| createdAt | datetime | |
| — | index (userId, createdAt) | |
| — | index (userId, type, createdAt) | covers the Wallet page's per-tab (Deposits/Rentals/Refunds/Referrals) history query |

## `referrals`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| referrerId | uuid → `users.id` | |
| referredId | uuid → `users.id`, **unique** | one referral record per referred user |
| totalEarnedCents | int, default 0 | running total, checked against the $1,000 lifetime cap on every commission credit |
| createdAt | datetime | start of the 40-day attribution window |
| — | index (referrerId) | |

## `webhooks`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| userId | uuid → `users.id`, **unique** | one webhook per user, enforced at the DB level (not just application logic) |
| url | string | re-validated against the SSRF guard on every delivery, not just at save time |
| signingSecretEncrypted | string | AES-256-GCM encrypted at rest (`secret-cipher.ts`); decrypted only to HMAC-SHA256 sign each delivery (`X-DiceSMS-Signature: sha256=<hex>`) |
| isActive | bool, default true | |
| createdAt | datetime | |

## `notifications`

In-app notification feed backing the dashboard TopBar's bell icon.

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| userId | uuid → `users.id` | |
| type | enum `NotificationType` (`SMS_RECEIVED`/`REFERRAL_COMMISSION`/`LTR_RENEWED`/`LTR_EXPIRED`) | |
| title, body | string | |
| meta | json? | |
| readAt | datetime? | |
| createdAt | datetime | |
| — | index (userId, createdAt) | |

## `fraud_flags`

Automated fraud/risk signals for admin review at `/admin/fraud` (`FraudDetectionCron`, hourly) — flag only, never auto-acted-on.

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| type | enum `FraudFlagType` (`SHARED_SIGNUP_IP`/`RENTAL_VELOCITY`/`REFERRAL_VELOCITY`) | |
| userId | uuid → `users.id` | for `REFERRAL_VELOCITY`, the referrer, not a referred account |
| detail | string | human-readable summary |
| meta | json? | |
| status | enum `FraudFlagStatus` (`OPEN`/`DISMISSED`), default `OPEN` | |
| createdAt | datetime | |
| reviewedAt | datetime? | |
| — | index (status, createdAt) | |
| — | index (userId, type, status) | covers the cron's per-candidate idempotency check (an existing OPEN flag of this type for this user) |

## `push_devices` — registration not implemented

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| userId | uuid → `users.id` | not currently indexed — no code queries this table by anything today, since nothing registers a device (no mobile client exists yet) |
| deviceToken | string, **unique** | |
| platform | enum `PushPlatform` (`IOS`/`ANDROID`) | |
| createdAt | datetime | |

## `pending_deposits`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| userId | uuid → `users.id` | |
| gatewayPaymentId | string, **unique** | looked up on every deposit-confirmation webhook |
| amountCents | int | |
| status | enum `DepositStatus` (`WAITING`/`CONFIRMING`/`FINISHED`/`FAILED`/`EXPIRED`), default `WAITING` | |
| createdAt / updatedAt | datetime | |
| — | index (status, createdAt) | covers `PendingDepositExpiryCron`'s exact where clause |

## `contact_messages`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| email | string | |
| message | string | |
| adminReply | string? | |
| repliedAt | datetime? | |
| repliedByAdminId | string? | |
| createdAt | datetime | |
| — | index (createdAt) | |

"New" vs "Replied" (the admin queue's status filter) is derived from `repliedAt IS NULL`/`IS NOT NULL` — no separate status enum to drift out of sync with whether a reply was actually sent (`AdminContactService.findAll`/`.reply`).

## `faq_items` / `features`

Both: `id`, a content column or two (`category`/`question`/`answer` for FAQ; `icon`/`title`/`body` for Features), `sortOrder` (default 0), `isActive` (default true), `createdAt`/`updatedAt`.

## `testimonials`

Same admin-curated-marketing-content shape as `faq_items`/`features` above, shown on the marketing pages.

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| name | string | |
| rating | int | 1-5 |
| quote | string | |
| sortOrder | int, default 0 | |
| isActive | bool, default true | |
| createdAt / updatedAt | datetime | |

## `static_pages`

| id | slug (**unique**) | title | content (default `""`) | updatedAt |

## `blog_posts`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| slug | string, **unique** | server-generated from title at creation, never regenerated |
| title, excerpt, content | string | |
| coverImageUrl | string? | |
| category | string, default `"Announcement"` | free-text, admin-editable |
| authorName | string, default `"Platform Operations"` | |
| authorRole | string, default `"Team"` | |
| isPublished | bool, default **true** | new posts are live immediately |
| publishedAt | datetime? | |
| createdAt / updatedAt | datetime | |

## `announcement_banner` / `site_settings` — singleton tables

Both use a fixed PK (`id = "singleton"`) so admin writes and public reads both always target the same row: `message`/`isEnabled` for the banner; `siteName`/`supportEmail` for settings.

## `password_reset_tokens`

`id`, `userId` → `users.id`, `tokenHash` (**unique**), `expiresAt`, `usedAt?`, `createdAt`.

## `email_verification_tokens`

`id`, `userId` → `users.id`, `tokenHash` (**unique**), `codeHash?` (sha256 of the 6-digit code sent alongside the link; null only for rows created before codes existed), `expiresAt`, `usedAt?`, `createdAt`. Index on `userId` (looked up on every verification attempt).

## `two_factor_codes`

Email-delivered 2FA codes — one row per code sent, for either a login challenge or the confirm-before-enabling step.

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| userId | uuid → `users.id` | |
| codeHash | string | sha256 |
| expiresAt | datetime | 10-minute TTL — short-lived by design, unlike `email_verification_tokens`'s 24-hour window |
| usedAt | datetime? | |
| createdAt | datetime | matched by userId + recency, not by hash, so a resend supersedes the previous code rather than both remaining valid |
| — | index (userId) | the highest-churn query against this table |

## `admin_audit_log`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| adminId | uuid → `users.id`, `onDelete: Restrict` | an audit row must survive whoever performed the action — not currently indexed on its own (only ever queried by `action`/`target` search + `createdAt`, never filtered by admin) |
| action | string | |
| target | string? | free-text reference to the affected entity's id — a polymorphic association (User, Rental, Provider, Service, ...) by design, so it isn't a typed FK |
| meta | json? | |
| createdAt | datetime | |
| — | index (createdAt) | the admin audit-log page paginates newest-first over this append-only table |

## Normalization notes

Structurally the schema is in 3NF/BCNF — every table uses a single-column surrogate key (so 2NF's partial-dependency case can't arise), and there's no accidental transitive dependency anywhere. A handful of fields are *intentionally* denormalized, each for a specific, verified reason rather than oversight:

- `users.balanceCents`, `transactions.balanceAfterCents`, `referrals.totalEarnedCents`, `provider_accounts.liveBalanceCents` — materialized running totals/snapshots that could in principle be re-derived (summing `transactions`, etc.), kept instead for query performance and, for the ledger fields, audit-trail immutability. Every balance-changing code path updates the running total and writes the matching `transactions` row inside the same DB transaction (verified in `wallet.service.spec.ts`, `rental-polling.processor.spec.ts`, `admin-users.service.spec.ts`, `admin-payments.service.spec.ts`).
- `rentals.costCents` — a snapshot of what was actually charged, deliberately independent of `services.basePriceCents`, which can change later without retroactively altering historical rentals.
- `services.category` / `blog_posts.category` — free text rather than a foreign key to a lookup table. Trades away referential integrity (a typo'd category isn't caught by the DB) for not needing a migration every time an admin wants a new category.
- `admin_audit_log.target` — a polymorphic, untyped reference (see above) — the standard tradeoff for an audit log that spans many different entity types.
