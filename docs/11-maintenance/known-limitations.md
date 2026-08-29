# Known Limitations

Stated plainly, with impact and a recommended path forward for each.

## Peer-to-Peer Wallet Transfer Is Unreachable

**Limitation:** Sending balance is gated by `User.transfersEnabled` (default `false`), but no code anywhere — not a self-service toggle, not an admin control — ever sets it to `true`.
**Impact:** The Transfer tab in the wallet's Add Funds modal will always fail with `TRANSFERS_DISABLED` for every real user.
**Workaround:** None from the product UI. A database update (`UPDATE users SET "transfersEnabled" = true WHERE id = ...`) is the only way to enable it today.
**Recommended fix:** Add either a self-service toggle (on the Profile page) or an admin control (in the user-adjust flow) to set this flag — both are small additions given the backend logic is already complete and tested.

## Email Delivery Requires Manual Gmail Setup, or Silently Falls Back

**Limitation:** Without `GMAIL_USER`/`GMAIL_APP_PASSWORD`, password-reset and verification emails are only ever logged, never sent.
**Impact:** Password reset is unusable for real users until real SMTP credentials are configured. A Gmail personal-account SMTP relay is also not a scalable production email solution (rate limits, deliverability).
**Recommended fix:** A transactional email provider (Postmark, SendGrid, etc.) before real launch — `.env.example` already gestures at Postmark, but no code implements it.

## No Automated Backups

**Limitation:** No backup pipeline exists for a database holding real financial balances.
**Impact:** A database loss or corruption event has no recovery path today beyond whatever the hosting platform itself might provide.
**Recommended fix:** See [`../08-devops/backup-recovery.md`](../08-devops/backup-recovery.md) — treat as blocking before handling real user funds.

## Long-Term Rental Not Implemented

**Limitation:** `Service.ltrDailyPriceCents` and `Rental.isLtr`/`autoRenew` exist in the schema; nothing reads or bills against them.
**Impact:** Users cannot rent a number for an extended period with a daily auto-renewing fee — only short-term rentals work.
**Recommended fix:** A billing cron reading `autoRenew`-flagged rentals daily, plus the corresponding UI — a real feature project, not a small fix.

## No Multi-Provider Failover in Practice

**Limitation:** The `ProviderRouterService` architecture supports multiple simultaneously-active providers with automatic failover, but only one provider is realistically configured active in any given environment today (dev uses `mock`; a real deployment would use `sms-man`).
**Impact:** If the single active provider goes down, rentals fail — there is no second live provider to fail over to in practice, even though the code path for it exists and is exercised in `RentalsService`'s tests.
**Recommended fix:** Configure and activate a second real provider account (`tellabot` already has adapter code) before relying on failover operationally.

## No Fraud/Risk Automation

**Limitation:** Only manual ban/adjust exists; no automated detection of multi-accounting, referral abuse, or unusual rental velocity.
**Impact:** Abuse must be caught by an admin noticing it, not by the system flagging it.
**Recommended fix:** Tracked as Phase 2 (`/admin/fraud` already exists as a page shell for this).

## No Outbound Webhooks or Push Notifications Reach Anyone

**Limitation:** Both the `Webhook` (user-configured HTTP callbacks) and `PushDevice`/FCM (mobile push) delivery paths have data models and, for push, a built pipeline — but nothing triggers either in production because no delivery code (webhooks) or client app (push) exists yet.
**Impact:** A user cannot be notified in real time except by refreshing the dashboard, which relies on client-side polling.
**Recommended fix:** Build the webhook delivery worker (Phase 2); build the mobile app to make the existing push pipeline useful.

## No CI Pipeline

**Limitation:** Nothing runs tests/lint/build automatically on a pull request.
**Impact:** A regression can be merged without anyone running the test suite.
**Recommended fix:** See [`../08-devops/ci-cd.md`](../08-devops/ci-cd.md) — low effort given the test suite already exists and passes.

## Platform Not Yet Deployed to Production

**Limitation:** All verification has happened in a local Docker environment.
**Impact:** No real-world traffic, real payment, or production infrastructure has exercised this system yet.
**Recommended fix:** Work through [`../08-devops/deployment.md`](../08-devops/deployment.md)'s checklist before announcing a launch.
