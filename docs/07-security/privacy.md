# Data Privacy

**This document describes what the code actually collects and stores. It is not a legal compliance statement — no GDPR/CCPA/other regulatory compliance claim is made or implied here; consult legal counsel before publishing a customer-facing privacy claim.**

## Personal Data Collected

| Data | Where stored | Why |
|---|---|---|
| Email | `users.email` | Login identity, communication |
| Password (hashed, never plaintext) | `users.passwordHash` | Authentication |
| Phone numbers rented | `rentals.phoneNumber` | The product itself — these are the platform's own rented numbers, not the user's personal number |
| Verification codes received | `sms_codes.code`, `.fullText` | The product itself |
| Balance &amp; transaction history | `transactions.*` | Financial record-keeping |
| Transfer counterparty email | `transactions.meta.toEmail`/`.fromEmail` | Shown to the transacting user in their own history |
| IP address | **Not stored.** No column or log table captures it, and no code path reads `request.ip` anywhere in the backend (verified by search). `User.newIpConfirmation` is a boolean column that exists but is never read or written by any service — a schema placeholder for an unbuilt feature, not partial functionality |
| Google account email (OAuth) | `users.email` (same column as password signup) | Login identity |
| 2FA secret | `users.twoFactorSecret` | TOTP verification |

## Why Data Is Collected

Strictly for operating the product: authenticating the account, delivering the rental/verification service, maintaining a financial ledger, and (for transfers/referrals) letting a user see who they transacted with.

## Where Data Is Stored

A single PostgreSQL database, self-hosted per the deployment target (see [`../08-devops/deployment.md`](../08-devops/deployment.md)) — no third-party data-processor beyond the wholesale SMS provider (which necessarily sees the rented phone number and the code sent to it) and the payment gateway (which sees deposit amounts and the crypto address used).

## Data Retention

**No automated retention/deletion policy exists in code.** Data persists indefinitely except:
- Soft-deleted accounts (`User.deletedAt`) — the row and its full history remain in the database (deliberately, for financial audit purposes), just gated out of login.
- Single-use tokens (password reset, email verification) — marked `usedAt` after consumption but not deleted.

## Data Deletion

`POST /auth/delete-account` performs a **soft delete** — it never removes the row. It sets `deletedAt` + `isBanned: true` (reusing the login gate) and bumps `tokenVersion` (kills the active session), but the account's email, rental history, and transaction ledger remain in the database permanently. **There is no hard-delete / right-to-erasure implementation.**

## Access Controls

- Every user can only read their own rentals/transactions/profile via the session-based API — no endpoint lets one user query another's private data.
- Admins can see any user's balance/rentals/ban status via the admin console; every such view/action is logged to `admin_audit_log` for accountability.

## Sensitive Information Handling

- Passwords, the TOTP secret, and API keys are never returned by any API response after their initial creation.
- The legacy API's `api_key` is a bearer credential — anyone holding it can act as that user on that surface. Its hash-only storage means a stolen database backup does not reveal usable keys.
