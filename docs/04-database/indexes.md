# Database Indexes

Every index below is declared explicitly in `schema.prisma` (Prisma also creates an implicit unique index for every `@id` and `@unique` column, not re-listed here individually beyond noting which columns carry one).

## Explicit Composite/Query Indexes

| Table | Columns | Type | Purpose |
|---|---|---|---|
| `rentals` | `(userId, status)` | Index | Optimizes "this user's currently active (WAITING) rentals" — checked on every new rental request to enforce the concurrency limit, and rendered on the dashboard |
| `transactions` | `(userId, createdAt)` | Index | Optimizes the wallet transaction history query (per-user, newest first, paginated) |
| `service_suggestions` | `(status, createdAt)` | Index | Optimizes the admin suggestions queue (pending-first, ordered) |

## Unique Constraints (also function as indexes)

| Table | Columns | Purpose |
|---|---|---|
| `users` | `email` | Login lookup, prevents duplicate accounts |
| `users` | `apiKeyHash` | Legacy API key lookup |
| `users` | `referralCode` | Referral link resolution |
| `services` | `code` | Service lookup by code (used constantly — every rental, every legacy API call) |
| `provider_accounts` | `providerName` | |
| `provider_service_map` | `(serviceId, providerAccountId)` | Prevents duplicate wholesale-cost mappings for the same service+provider pair |
| `rentals` | `(providerAccountId, providerActivationId)` | Prevents creating a duplicate local rental row for the same upstream provider activation |
| `referrals` | `referredId` | Enforces one referral record per referred user |
| `push_devices` | `deviceToken` | |
| `pending_deposits` | `gatewayPaymentId` | Deposit lookup on webhook arrival |
| `blog_posts`, `static_pages` | `slug` | Public URL lookup |
| `password_reset_tokens`, `email_verification_tokens` | `tokenHash` | Token lookup on reset/verify |

## Query Patterns These Support

- **Rental creation** (`(userId, status)`): counting active rentals to enforce `rentalLimit` before allowing a new one.
- **Wallet page / Payments** (`(userId, createdAt)`): the paginated, filterable transaction ledger — the highest-traffic read query in the app given wallet polling.
- **Legacy API** (`services.code` unique index): every `getNumber`/`getPrices` call resolves a service by its code.
- **Admin suggestions queue** (`(status, createdAt)`): showing pending suggestions first without a full table scan.

## Not Indexed (Notable)

- `Rental.status` alone (only as part of the `(userId, status)` composite) — an admin-wide "all WAITING rentals across every user" query (used by `AdminOverviewService.getStats`) is a full-table count, not an indexed lookup. At current data volume this is not a measured problem (**Requires confirmation** at higher scale).
- No full-text search index exists anywhere — service/blog search is a simple `contains` filter, not a dedicated search index. See [`../06-frontend/data-flow.md`](../06-frontend/data-flow.md) and [`12-reference/faq.md`](../12-reference/faq.md) for how search is actually implemented today.
