# Entity Relationships (ERD)

Core revenue-flow entities — the ones at the center of the business. See [`schema.md`](schema.md) for every column and the remaining, mostly-independent CMS/audit tables.

```mermaid
erDiagram
    USER ||--o{ RENTAL : "rents"
    USER ||--o{ TRANSACTION : "owns ledger"
    USER ||--o{ PENDING_DEPOSIT : "initiates"
    USER ||--o{ REFERRAL : "refers (as referrer)"
    USER ||--o| REFERRAL : "was referred (as referred)"
    USER ||--o{ WEBHOOK : "configures"
    USER ||--o{ PUSH_DEVICE : "registers"
    SERVICE ||--o{ RENTAL : "rented as"
    SERVICE ||--o{ PROVIDER_SERVICE_MAP : "priced via"
    PROVIDER_ACCOUNT ||--o{ PROVIDER_SERVICE_MAP : "priced via"
    PROVIDER_ACCOUNT ||--o{ RENTAL : "fulfills"
    RENTAL ||--o{ SMS_CODE : "receives"

    USER {
        uuid id PK
        string email UK
        int balanceCents
        string role
        string referralCode UK
        bool twoFactorEnabled
        bool isBanned
    }
    SERVICE {
        uuid id PK
        string name
        string code UK
        int basePriceCents
        bool isActive
    }
    PROVIDER_ACCOUNT {
        uuid id PK
        string providerName UK
        int liveBalanceCents
        int priority
        bool isActive
    }
    PROVIDER_SERVICE_MAP {
        uuid id PK
        int providerCostCents
    }
    RENTAL {
        uuid id PK
        string phoneNumber
        string status
        int costCents
        datetime expiresAt
    }
    SMS_CODE {
        uuid id PK
        string code
        datetime receivedAt
    }
    TRANSACTION {
        uuid id PK
        string type
        int amountCents
        int balanceAfterCents
    }
    REFERRAL {
        uuid id PK
        int totalEarnedCents
    }
    PENDING_DEPOSIT {
        uuid id PK
        int amountCents
        string status
    }
```

## Cardinality Summary

| Relationship | Cardinality | Enforced by |
|---|---|---|
| User → Rental | one-to-many | FK `rentals.userId` |
| User → Transaction | one-to-many | FK `transactions.userId` |
| User → Referral (as referrer) | one-to-many | FK `referrals.referrerId` |
| User → Referral (as referred) | one-to-**one** | FK `referrals.referredId`, unique |
| User → User (self, referral attribution) | one-to-many | FK `users.referredById` |
| Service ↔ ProviderAccount | many-to-many | via `provider_service_map`, unique on the pair |
| ProviderAccount → Rental | one-to-many | FK `rentals.providerAccountId` |
| Rental → SmsCode | one-to-many | FK `sms_codes.rentalId` — a service marked `multipleSms` can receive more than one code per rental |

## CMS &amp; Support Tables (not on the diagram)

`FaqItem`, `Feature`, `StaticPage`, `BlogPost`, `AnnouncementBanner`, `SiteSetting`, `AdminAuditLog`, `ServiceSuggestion`, `PasswordResetToken`, `EmailVerificationToken` — each independent or with a simple optional FK to `User` (`ServiceSuggestion.userId` only). None of them participate in the rental/wallet transaction graph above.
