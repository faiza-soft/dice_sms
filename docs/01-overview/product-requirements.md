# Product Requirements Document

## Product Vision

A phone-number rental platform where the billing model itself is the trust mechanism: nothing is charged unless the rental actually works. Built to serve both a self-service dashboard user and a fully automated API integrator from the same account and balance.

## Personas / User Types

| Persona | Goals | Pain points addressed |
|---|---|---|
| **Individual user** | Verify one account quickly, cheaply, without exposing a real number | Doesn't want to pay for a number that never received a code |
| **Developer / reseller** | Rent numbers programmatically at scale | Needs a stable, documented, script-compatible API — not just a UI |
| **Referrer** | Earn passive income by bringing in new users | Needs a trackable link and a transparent earnings ledger |
| **Admin** | Run day-to-day operations without touching code | Needs to adjust prices, resolve disputes, and manage users from a UI |
| **Staff** | Support/triage without risk of accidental mutation | Needs visibility (users, payments, referrals, audit log) without edit access |

## User Goals

- Individual user: get a working number and a code, fast, and only pay if it worked.
- Developer: integrate once, keep using existing sms-activate-style automation.
- Admin: see the business's live state (users, revenue, provider health) and act on it from one screen.

## User Journeys

Full journey diagrams are in [`02-business/user-journeys.md`](../02-business/user-journeys.md). Summary:

- **Signup → Rent → Receive**: signup → dashboard → pick a service → rent → poll → code received (charged) or timeout (not charged)
- **Wallet**: dashboard → wallet → deposit (crypto) or transfer → balance updates
- **Referral**: profile/referrals page → copy link → shared → referred signup → commission accrues on their rentals
- **Admin**: login → `/admin` overview → a specific module (services, users, providers, payments, CMS) → action → audit log entry

## Feature Requirements & Priority

| Feature | Priority | Status |
|---|---|---|
| Rent a number, live status, auto-refund on timeout | Must Have | Built |
| Wallet — crypto deposit, P2P transfer, ledger | Must Have | Built |
| Email+password auth, session management | Must Have | Built |
| Google OAuth login | Should Have | Built |
| Two-factor authentication (TOTP) | Should Have | Built |
| Legacy sms-activate-compatible API | Must Have | Built |
| Admin: services/pricing, users, providers, payments | Must Have | Built |
| Admin: CMS (blog, FAQ, features, pages, banner) | Should Have | Built |
| Referral program | Should Have | Built |
| Public marketing site (landing, pricing, blog, legal) | Must Have | Built |
| Long-Term Rental (auto-renew, daily billing) | Should Have | **Not implemented** — schema fields exist, no billing logic |
| Multi-provider automatic failover (live, simultaneous) | Could Have | Architecture exists; only one provider active in current config |
| Fraud/risk automated detection | Could Have | **Not implemented** — manual ban/adjust only |
| Card / PayPal payment | Could Have | **Not implemented** |
| Native mobile app | Future | **Not implemented** — only the backend-for-frontend scaffold exists |
| Webhook delivery to end users | Future | **Not implemented** — data model exists, no delivery logic |
| Push notifications | Future | Partially built on the mobile-bff side (FCM pipeline coded); no client app consumes it yet |

## Acceptance Criteria (representative)

**Rent a number**
- Given sufficient balance and an active service, renting returns a `WAITING` rental with a phone number within the request/response cycle.
- Given a code arrives within the rental window, status becomes `RECEIVED`, balance is debited by exactly the service's price, and the code is visible to the user.
- Given no code arrives within the window, status becomes `EXPIRED` and balance is unchanged.
- Given the account already holds 20 active rentals, a new request is rejected with `TOO_MANY_ACTIVE_RENTALS`.

**Wallet deposit**
- Given a valid amount ≥ the minimum, a deposit request returns a pay address and amount for the selected currency (USDT or BTC).
- Given a valid, signature-verified webhook confirms payment, the balance is credited exactly once, even if the webhook is delivered more than once.

Full endpoint-level request/response and error contracts are in [`05-api/endpoints.md`](../05-api/endpoints.md).
