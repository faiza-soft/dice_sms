# 07 — Database Design

Source: `apps/backend/prisma/schema.prisma` (PostgreSQL via Prisma). Table IDs (`DB-XXX`) are used for traceability. All monetary fields are integer cents (BR — see `03-business-logic.md` NFR-004).

## DB-001 — `users`

| Field | Type | Constraints |
|---|---|---|
| id | String (uuid) | Primary Key |
| email | String | Unique, not null |
| passwordHash | String | Not null |
| balanceCents | Int | Not null, default 0 |
| apiKeyHash | String? | Unique, nullable |
| rentalLimit | Int | Not null, default 20 |
| referralCode | String | Unique, default `cuid()` |
| referredById | String? | Nullable, FK → `users.id` (self-relation, "Referrals") |
| transfersEnabled | Boolean | Not null, default false |
| newIpConfirmation | Boolean | Not null, default true |
| isBanned | Boolean | Not null, default false |
| createdAt | DateTime | Not null, default now() |
| updatedAt | DateTime | Not null, auto-updated |

Relations: `rentals[]`, `transactions[]`, `webhooks[]`, `pushDevices[]`, `pendingDeposits[]`, `referralsAsReferrer[]` (via `Referral.referrer`), `referralAsReferred` (via `Referral.referred`, one-to-one).

## DB-002 — `services`

| Field | Type | Constraints |
|---|---|---|
| id | String (uuid) | Primary Key |
| name | String | Not null |
| code | String | Unique, not null |
| basePriceCents | Int | Not null |
| ltrDailyPriceCents | Int? | Nullable (unused — LTR is out of scope, §1.6) |
| multipleSms | Boolean | Not null, default false |
| rentMinutes | Int | Not null, default 7 |
| isActive | Boolean | Not null, default true |
| createdAt | DateTime | Not null, default now() |

Relations: `providerMappings[]` (→ `provider_service_map`), `rentals[]`.

## DB-003 — `provider_accounts`

| Field | Type | Constraints |
|---|---|---|
| id | String (uuid) | Primary Key |
| providerName | String | Unique, not null (e.g. "mock", "sms-man") |
| apiKeyEncrypted | String | Not null |
| liveBalanceCents | Int | Not null, default 0 |
| priority | Int | Not null, default 100 (lower = tried first) |
| isActive | Boolean | Not null, default true |
| healthStatus | String | Not null, default "unknown" |
| createdAt | DateTime | Not null, default now() |

Relations: `serviceMappings[]`, `rentals[]`.

## DB-004 — `provider_service_map`

| Field | Type | Constraints |
|---|---|---|
| id | String (uuid) | Primary Key |
| serviceId | String | FK → `services.id`, not null |
| providerAccountId | String | FK → `provider_accounts.id`, not null |
| providerServiceCode | String | Not null (provider's native service code) |
| providerCostCents | Int | Not null (wholesale cost — never charged to the user) |

Constraints: **Unique(`serviceId`, `providerAccountId`)** — one mapping row per service-provider pair.

## DB-005 — `rentals`

| Field | Type | Constraints |
|---|---|---|
| id | String (uuid) | Primary Key |
| userId | String | FK → `users.id`, not null |
| serviceId | String | FK → `services.id`, not null |
| providerAccountId | String | FK → `provider_accounts.id`, not null |
| providerActivationId | String | Not null (provider's rental/activation id) |
| phoneNumber | String | Not null |
| status | RentalStatus (enum) | Not null, default `WAITING` |
| costCents | Int | Not null (= `services.basePriceCents` at creation time, BR-021) |
| areaCode | String? | Nullable |
| carrier | String? | Nullable |
| isLtr | Boolean | Not null, default false (unused — LTR out of scope) |
| autoRenew | Boolean | Not null, default false (unused — LTR out of scope) |
| expiresAt | DateTime | Not null |
| createdAt | DateTime | Not null, default now() |

Index: `(userId, status)` — supports the concurrency-limit count query (BR-020 step 4) and the user's rental list query.
Relations: `smsCodes[]`.

**Enum `RentalStatus`**: `WAITING`, `RECEIVED`, `CANCELLED`, `EXPIRED`, `FINISHED` (see BR-010/BR-011 for lifecycle rules).

## DB-006 — `sms_codes`

| Field | Type | Constraints |
|---|---|---|
| id | String (uuid) | Primary Key |
| rentalId | String | FK → `rentals.id`, not null |
| code | String | Not null |
| fullText | String? | Nullable (full SMS body, if captured) |
| receivedAt | DateTime | Not null, default now() |

## DB-007 — `transactions`

| Field | Type | Constraints |
|---|---|---|
| id | String (uuid) | Primary Key |
| userId | String | FK → `users.id`, not null |
| type | TransactionType (enum) | Not null |
| amountCents | Int | Not null (signed — negative for debits) |
| balanceAfterCents | Int | Not null (snapshot of the resulting balance) |
| meta | Json? | Nullable (e.g. `{ toEmail }`, `{ rentalId, service }`, `{ gatewayPaymentId }`) |
| createdAt | DateTime | Not null, default now() |

Index: `(userId, createdAt)` — supports the wallet history query (most recent N).

**Enum `TransactionType`**: `DEPOSIT`, `TRANSFER_IN`, `TRANSFER_OUT`, `RENTAL_CHARGE`, `RENTAL_REFUND`, `REFERRAL_COMMISSION`, `ADMIN_ADJUSTMENT`. This table is append-only (BR-040) — no update/delete code path exists.

## DB-008 — `pending_deposits`

| Field | Type | Constraints |
|---|---|---|
| id | String (uuid) | Primary Key |
| userId | String | FK → `users.id`, not null |
| gatewayPaymentId | String | Unique, not null |
| amountCents | Int | Not null (the requested amount, not necessarily the paid amount) |
| status | DepositStatus (enum) | Not null, default `WAITING` |
| createdAt | DateTime | Not null, default now() |
| updatedAt | DateTime | Not null, auto-updated |

**Enum `DepositStatus`**: `WAITING`, `CONFIRMING`, `FINISHED`, `FAILED`, `EXPIRED`.

## DB-009 — `referrals`

| Field | Type | Constraints |
|---|---|---|
| id | String (uuid) | Primary Key |
| referrerId | String | FK → `users.id`, not null |
| referredId | String | Unique, FK → `users.id`, not null (one referral record per referred user) |
| totalEarnedCents | Int | Not null, default 0 |
| createdAt | DateTime | Not null, default now() |

Note: table exists but referral commission logic is not yet implemented (BR-080).

## DB-010 — `webhooks`

| Field | Type | Constraints |
|---|---|---|
| id | String (uuid) | Primary Key |
| userId | String | FK → `users.id`, not null |
| url | String | Not null |
| secretHash | String | Not null |
| isActive | Boolean | Not null, default true |
| createdAt | DateTime | Not null, default now() |

Note: table exists for a future user-configurable outbound-webhook feature; no controller currently reads or writes this table — **TBD / Clarification Required**: confirm scope/priority.

## DB-011 — `push_devices`

| Field | Type | Constraints |
|---|---|---|
| id | String (uuid) | Primary Key |
| userId | String | FK → `users.id`, not null |
| deviceToken | String | Unique, not null |
| platform | PushPlatform (enum: `IOS`, `ANDROID`) | Not null |
| createdAt | DateTime | Not null, default now() |

Note: no backend endpoint yet registers rows here — the mobile-BFF's push consumer depends on a `GET /push-devices/by-user/:userId` endpoint that does not exist (see `05-system-workflow.md` §5.9).

## DB-012 — `admin_audit_log`

| Field | Type | Constraints |
|---|---|---|
| id | String (uuid) | Primary Key |
| adminId | String | Not null (no FK constraint — intentionally durable even if the admin account is later removed) |
| action | String | Not null (e.g. `user.adjust`, `service.create`, `provider.setActive`) |
| target | String? | Nullable (id of the affected entity) |
| meta | Json? | Nullable (the change payload) |
| createdAt | DateTime | Not null, default now() |

## Design Decisions

- **All money in integer cents** (NFR-004) — no `Decimal`/`Float` monetary field exists anywhere in the schema.
- **`provider_service_map` as an explicit junction table**, not a direct FK on `services`, so a service can in principle map to multiple providers (many-to-many), even though only one mapping per active provider is currently used (BR-031).
- **`transactions` is append-only** — the ledger pattern (BR-040) requires no update/delete capability by design.
- **No cascading deletes are defined** in the schema — deleting a `User` or `Service` row is not a supported operation in the current design (**TBD / Clarification Required**: confirm whether account deletion/GDPR-style erasure is a requirement; none exists today).
