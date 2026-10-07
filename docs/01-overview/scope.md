# System Scope

## In Scope (Currently Built &amp; Verified)

- User signup/login (email+password, Google OAuth), JWT session management, optional 2FA (TOTP + QR)
- Password reset, email verification flow (email delivery falls back to a log line if `RESEND_API_KEY`/`RESEND_FROM_EMAIL` aren't set — see [Known Limitations](../11-maintenance/known-limitations.md))
- Rent a number for a specific service; live status; cancel while waiting; auto-expiry with no charge
- Long-Term Rental: daily-billed number kept alive for repeat use, with a user-facing auto-renew toggle
- Outbound webhook delivery: HMAC-signed `sms.received` POST to a user-configured URL, retried with backoff
- Basic fraud/risk flagging (shared signup IPs, unusual rental velocity) for admin review — never auto-acted-on; manual ban/adjust remains how an admin actually responds
- Wallet: crypto deposit (USDT TRC-20, Bitcoin via NOWPayments), peer-to-peer transfer, full transaction ledger with search/filter
- Rental history and spending statistics
- Public service catalog with live pricing
- API key generation + a legacy sms-activate/DaisySMS-compatible API surface
- Referral program (commission, cap, attribution window)
- Admin console: services/pricing, users, providers (incl. real encrypted credentials and a one-click health/balance verification check), payments (incl. manual refund and CSV export), referrals, audit log, settings
- Admin CMS: blog (rich-text editor), FAQ, features, static pages, announcement banner
- Public marketing website: landing, pricing, features, API docs page, blog, FAQ, about, contact, status, referral program page, legal pages

## Out of Scope (Intentionally Not Supported)

- Native mobile application (no client app, and no backend-for-frontend for one — an earlier `apps/mobile-bff` scaffold was removed as unused, since no mobile client ever existed to consume it)
- Card / PayPal payments (crypto-only; the product UI shows these as "Coming Soon")
- Push notification delivery to an actual device (`PushDevice` in `schema.prisma` is a real, migrated table, but nothing populates or reads it now that mobile-bff — its only intended consumer — is gone; dropping the table is an open follow-up, not yet done)
- Simultaneous multi-provider active failover in production (the router/adapter architecture supports it; only one provider is configured active at a time today)

## Future Scope (Candidate, Not Committed)

These are architecturally plausible given the existing code, but are **recommendations**, not planned commitments:

- Activating a second provider adapter for real failover
- Building a native mobile app, including the backend-for-frontend it would need
- Card payment processor integration
- Automated fraud detection rules on top of the existing `Rental`/`Transaction`/`User` data

See [`12-reference/roadmap.md`](../12-reference/roadmap.md) for a prioritized version of this list.
