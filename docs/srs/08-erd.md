# 08 — ERD Documentation

Companion to `07-database-design.md` — this document defines entity relationships. Cardinality notation: `||--o{` = one-to-many, `||--||` = one-to-one, `}o--o{` = many-to-many (via junction table).

## Entity Relationship Diagram

```mermaid
erDiagram
    users ||--o{ rentals : "has"
    users ||--o{ transactions : "has"
    users ||--o{ pending_deposits : "has"
    users ||--o{ webhooks : "has"
    users ||--o{ push_devices : "has"
    users ||--o{ users : "referred (self-relation)"
    users ||--o{ referrals : "referrer"
    users ||--|| referrals : "referred (unique)"

    services ||--o{ rentals : "fulfills"
    services ||--o{ provider_service_map : "mapped via"

    provider_accounts ||--o{ rentals : "fulfilled by"
    provider_accounts ||--o{ provider_service_map : "mapped via"

    rentals ||--o{ sms_codes : "receives"

    users {
        string id PK
        string email UK
        int balanceCents
        string apiKeyHash UK
        int rentalLimit
        string referralCode UK
        string referredById FK
        bool transfersEnabled
        bool isBanned
    }
    services {
        string id PK
        string name
        string code UK
        int basePriceCents
        bool isActive
    }
    provider_accounts {
        string id PK
        string providerName UK
        int liveBalanceCents
        int priority
        bool isActive
    }
    provider_service_map {
        string id PK
        string serviceId FK
        string providerAccountId FK
        string providerServiceCode
        int providerCostCents
    }
    rentals {
        string id PK
        string userId FK
        string serviceId FK
        string providerAccountId FK
        string phoneNumber
        string status
        int costCents
        datetime expiresAt
    }
    sms_codes {
        string id PK
        string rentalId FK
        string code
        datetime receivedAt
    }
    transactions {
        string id PK
        string userId FK
        string type
        int amountCents
        int balanceAfterCents
    }
    pending_deposits {
        string id PK
        string userId FK
        string gatewayPaymentId UK
        string status
    }
    referrals {
        string id PK
        string referrerId FK
        string referredId FK_UK
        int totalEarnedCents
    }
    webhooks {
        string id PK
        string userId FK
        string url
    }
    push_devices {
        string id PK
        string userId FK
        string deviceToken UK
        string platform
    }
    admin_audit_log {
        string id PK
        string adminId
        string action
        string target
    }
```

## Relationship Notes

| Relationship | Cardinality | Notes |
|---|---|---|
| `users` → `rentals` | 1:N | A user has many rentals; a rental belongs to exactly one user. |
| `users` → `transactions` | 1:N | Append-only ledger per user (BR-040). |
| `users` → `users` (self, `referredById`) | 1:N | A user may be referred by at most one other user; a user may refer many. |
| `users` → `referrals` (as referrer) | 1:N | One referrer can have many `Referral` rows. |
| `users` → `referrals` (as referred) | 1:1 | `referredId` is unique — a user can only be the "referred" party once. |
| `services` → `rentals` | 1:N | A service can be rented many times. |
| `services` ↔ `provider_accounts` (via `provider_service_map`) | M:N | A service may map to multiple providers in principle; a provider serves multiple services. Only one mapping per (service, provider) pair (unique constraint, DB-004). |
| `provider_accounts` → `rentals` | 1:N | Every rental records which provider fulfilled it. |
| `rentals` → `sms_codes` | 1:N | A rental can accumulate multiple codes (multi-SMS services) even though only the latest is surfaced by `RentalsService.toDto` (`smsCodes.at(-1)`). |
| `users` → `pending_deposits` | 1:N | |
| `users` → `webhooks` | 1:N | Table exists, unused feature (see DB-010 note). |
| `users` → `push_devices` | 1:N | Table exists, unused feature (see DB-011 note). |
| `admin_audit_log` → (no FK) | — | `adminId`/`target` are plain string fields, not foreign keys, intentionally — an audit record must remain readable even if the referenced admin or entity is later removed. |

## Referential Integrity Notes

- No cascading delete rules are defined anywhere in the schema (see `07-database-design.md` Design Decisions).
- `provider_service_map`'s composite unique key (`serviceId`, `providerAccountId`) is the mechanism `RentalsService.create` relies on to look up exactly one mapping row (BR-031) — this is a **structural constraint the business logic depends on**; removing it would allow ambiguous provider selection.
