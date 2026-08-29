# Database Schema

Column-level detail for every table, taken directly from `apps/backend/prisma/schema.prisma`. `?` after a type = nullable. Default values shown where declared.

## `users`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| email | string, **unique** | |
| passwordHash | string | argon2 |
| balanceCents | int, default 0 | |
| apiKeyHash | string?, **unique** | sha256 hash; raw key never stored |
| rentalLimit | int, default 20 | admin-adjustable |
| referralCode | string, **unique**, default `cuid()` | |
| referredById | string? → `users.id` | self-relation |
| transfersEnabled | bool, default false | |
| newIpConfirmation | bool, default true | |
| isBanned | bool, default false | |
| role | enum `Role` (`user`/`staff`/`admin`), default `user` | |
| tokenVersion | int, default 0 | bumped on logout/reset — invalidates prior JWTs |
| emailVerifiedAt | datetime? | |
| twoFactorSecret | string? | |
| twoFactorEnabled | bool, default false | |
| deletedAt | datetime? | soft-delete marker |
| createdAt / updatedAt | datetime | |

## `services`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| name | string | |
| code | string, **unique** | |
| basePriceCents | int | retail price |
| ltrDailyPriceCents | int? | for long-term rental — **field unused, no billing logic reads it** |
| multipleSms | bool, default false | |
| rentMinutes | int, default 7 | |
| isActive | bool, default true | |
| createdAt | datetime | |

## `provider_accounts`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| providerName | string, **unique** | |
| apiKeyEncrypted | string | |
| liveBalanceCents | int, default 0 | |
| priority | int, default 100 | lower = tried first |
| isActive | bool, default true | |
| healthStatus | string, default `"unknown"` | `healthy` / `degraded` / `down` |
| createdAt | datetime | |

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
| costCents | int | |
| areaCode | string? | |
| carrier | string? | |
| isLtr | bool, default false | **unused — no LTR billing logic** |
| autoRenew | bool, default false | **unused — same** |
| refundedAt | datetime? | guards against double-refunding |
| expiresAt | datetime | |
| createdAt | datetime | |
| — | **unique** (providerAccountId, providerActivationId) | |
| — | index (userId, status) | |

## `sms_codes`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| rentalId | uuid → `rentals.id` | |
| code | string | |
| fullText | string? | |
| receivedAt | datetime | |

## `transactions`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| userId | uuid → `users.id` | |
| type | enum `TransactionType` (`DEPOSIT`/`TRANSFER_IN`/`TRANSFER_OUT`/`RENTAL_CHARGE`/`RENTAL_REFUND`/`REFERRAL_COMMISSION`/`ADMIN_ADJUSTMENT`) | |
| amountCents | int | signed — negative for a charge |
| balanceAfterCents | int | snapshot, not recomputed |
| meta | json? | shape varies by type (`service`, `rentalId`, `toEmail`, `fromEmail`, `adminId`, ...) |
| createdAt | datetime | |
| — | index (userId, createdAt) | |

## `referrals`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| referrerId | uuid → `users.id` | |
| referredId | uuid → `users.id`, **unique** | one referral record per referred user |
| totalEarnedCents | int, default 0 | |
| createdAt | datetime | |

## `webhooks` — Not implemented (delivery)

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| userId | uuid → `users.id` | |
| url | string | |
| secretHash | string | |
| isActive | bool, default true | |
| createdAt | datetime | |

## `push_devices` — Not implemented (registration)

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| userId | uuid → `users.id` | |
| deviceToken | string, **unique** | |
| platform | enum `PushPlatform` (`IOS`/`ANDROID`) | |
| createdAt | datetime | |

## `pending_deposits`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| userId | uuid → `users.id` | |
| gatewayPaymentId | string, **unique** | |
| amountCents | int | |
| status | enum `DepositStatus` (`WAITING`/`CONFIRMING`/`FINISHED`/`FAILED`/`EXPIRED`), default `WAITING` | |
| createdAt / updatedAt | datetime | |

## `faq_items` / `features`

Both: `id`, a content column or two (`category`/`question`/`answer` for FAQ; `icon`/`title`/`body` for Features), `sortOrder` (default 0), `isActive` (default true), `createdAt`/`updatedAt`.

## `static_pages`

| id | slug (**unique**) | title | content (default `""`) | updatedAt |

## `blog_posts`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| slug | string, **unique** | server-generated from title at creation, never regenerated |
| title, excerpt, content | string | |
| coverImageUrl | string? | |
| isPublished | bool, default **true** | new posts are live immediately |
| publishedAt | datetime? | |
| createdAt / updatedAt | datetime | |

## `announcement_banner` / `site_settings` — singleton tables

Both use a fixed PK (`id = "singleton"`) so admin writes and public reads both always target the same row: `message`/`isEnabled` for the banner; `siteName`/`supportEmail` for settings.

## `password_reset_tokens` / `email_verification_tokens`

Both: `id`, `userId` → `users.id`, `tokenHash` (**unique**), `expiresAt`, `usedAt?`, `createdAt`.

## `admin_audit_log`

| id | adminId | action (string) | target (string?) | meta (json?) | createdAt |

## `service_suggestions`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| name | string | |
| note | string? | |
| submittedEmail | string? | |
| userId | uuid? → `users.id` | nullable — a logged-out visitor can also suggest |
| status | enum `SuggestionStatus` (`PENDING`/`APPROVED`/`REJECTED`), default `PENDING` | |
| createdAt | datetime | |
| reviewedAt | datetime? | |
| — | index (status, createdAt) | |
