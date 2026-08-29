# Database Normalization

The schema is normalized to 3NF for its transactional core, with two deliberate denormalizations for correctness and audit reasons.

## 1NF

Every column holds a single, atomic value. The one exception is `Transaction.meta` (JSON) — see "Intentional Denormalization" below.

## 2NF

Every non-key column depends on the whole primary key. No composite primary keys exist in the schema (every table uses a single-column uuid PK), so 2NF is satisfied trivially everywhere except the join table `provider_service_map`, whose non-key column (`providerCostCents`) depends on the full (`serviceId`, `providerAccountId`) pair it's unique on, not on either alone.

## 3NF

No non-key column depends on another non-key column. Example: `Rental.costCents` is captured **at rental time** rather than being derived by joining to `Service.basePriceCents` at read time — this is deliberate (see below), not a normalization violation, since it represents a historical fact (the price *at the time of that rental*), not a duplicate of the service's current price.

## Intentional Denormalization

| Field | Why it's denormalized | Consequence accepted |
|---|---|---|
| `Rental.costCents` | Captures the price actually charged at rental time | A later change to `Service.basePriceCents` never retroactively changes a past rental's recorded cost |
| `Transaction.balanceAfterCents` | A snapshot of the balance immediately after this transaction | Removes the need to sum the entire ledger to answer "what was the balance on date X" — trades storage for read simplicity on an append-only table |
| `Transaction.meta` (JSON) | Different transaction types need different metadata (a rental's service name, a transfer's counterparty email, an admin's id) | No single fixed shape — the tradeoff for one flexible column instead of five mostly-null ones |
| `Referral.totalEarnedCents` | A running total, rather than summing every `REFERRAL_COMMISSION` transaction for that referral on every read | Must be kept in sync wherever a commission is credited (currently only one code path does this — `rental-polling.processor.ts`) |

## Data Integrity Rules

- **Money is never a float** — always an integer count of cents, eliminating an entire class of rounding-related integrity bugs.
- **The transaction ledger is append-only** — no code path updates or deletes a `Transaction` row after creation.
- **Balance changes are atomic** — `WalletService.transfer` uses a conditional `updateMany` (`WHERE balanceCents >= amount`) inside a `$transaction`, not a read-then-write, so two concurrent operations can't both pass a stale check and overdraw a balance.
- **Soft delete, not hard delete** — `User.deletedAt` preserves rental/transaction history for audit purposes; no code path issues a hard `DELETE` on a `users` row.

## Referential Integrity

Enforced by Prisma's own foreign-key relations (backed by real Postgres foreign keys) on every relation in [`relationships.md`](relationships.md) — no orphaned-row cleanup logic exists because the database itself rejects a row that would violate a foreign key.
