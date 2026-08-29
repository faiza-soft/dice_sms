# User Journeys

## Signup &amp; First Rental

```mermaid
flowchart LR
    A[Visit public site] --> B[/signup/]
    B --> C{Auth method}
    C -->|Email+password| D[Argon2 hash, JWT issued]
    C -->|Google Sign-In| D
    D --> E[/dashboard/]
    E --> F[Pick a service, Rent Number]
    F --> G[Rental: WAITING]
    G --> H{Code arrives<br/>within window?}
    H -->|Yes| I[RECEIVED — balance debited]
    H -->|No, timeout| J[EXPIRED — no charge]
```

## Wallet — Deposit

```mermaid
flowchart LR
    A[/wallet/] --> B[+ Add Funds]
    B --> C[Choose amount + USDT/BTC]
    C --> D[NOWPayments pay address returned]
    D --> E[User sends crypto]
    E --> F[Gateway posts signed webhook]
    F --> G{Signature valid?}
    G -->|Yes| H[Balance credited, DEPOSIT transaction]
    G -->|No| I[401, deposit stays pending]
```

## Referral

```mermaid
flowchart LR
    A[Existing user] --> B[/referrals — copy link/]
    B --> C[New user signs up via link]
    C --> D[Referral row created]
    D --> E[Referred user rents &amp; is charged]
    E --> F{Within 40-day window<br/>and under $1,000 cap?}
    F -->|Yes| G[Referrer earns 5% commission]
    F -->|No| H[No commission]
```

## Admin Operations

```mermaid
flowchart LR
    A[/login as admin or staff/] --> B[/admin — Overview/]
    B --> C{Which module?}
    C --> D[Users: view, ban, adjust*]
    C --> E[Services: pricing]
    C --> F[Providers: activate/priority]
    C --> G[Payments: refund*, export]
    C --> H[CMS: blog/FAQ/features/pages]
    D --> I[AdminAuditLog entry written]
    G --> I
```
*Mutating actions (adjust, refund) are admin-only — staff can reach the same screens read-only. See [`permissions.md`](permissions.md).

## Legacy API Integration (Developer)

```mermaid
flowchart LR
    A[Generate API key on /profile] --> B[Script calls action=getNumber]
    B --> C[ACCESS_NUMBER:id:phone]
    C --> D[Poll action=getStatus every 3s]
    D --> E{Code ready?}
    E -->|Yes| F[STATUS_OK:code]
    E -->|No| D
```
