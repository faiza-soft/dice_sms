# Known Limitations

Stated plainly, with impact and a recommended path forward for each.

## ~~Peer-to-Peer Wallet Transfer Is Unreachable~~ (fixed)

Sending balance was gated by `User.transfersEnabled` (default `false`) with nothing to ever set it `true` — a self-service toggle now exists on the Profile page's "Wallet & Transfers" card (`PATCH /auth/transfers-enabled`), and the admin user-adjust flow can set it directly too.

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

## ~~No Fraud/Risk Automation~~ (basic flagging built)

`FraudDetectionCron` (`apps/backend/src/admin/fraud-detection.cron.ts`, hourly) now flags two patterns for admin review at `/admin/fraud` — shared signup IPs across accounts, and users creating an unusually high number of rentals in an hour (`RENTAL_VELOCITY_THRESHOLD = 20` in an hour). **Flag only, by design — nothing here auto-bans**; an admin reviews each `FraudFlag` at `/admin/fraud` and either dismisses it or goes to Users to actually ban, same as any other manual decision. Idempotent (never creates a second OPEN flag for the same user+pattern). The self-referral guard from earlier (`auth.service.ts`'s `signup()` skipping the `Referral` row on a matching signup IP) is a separate, narrower check on the same `User.signupIp` data — it acts automatically (withholds commission) rather than flagging, since withholding money nobody's received yet carries none of auto-ban's risk.

Real gaps still open: no ring-abuse detection (a referrer and several referred accounts each signing up from a *different* IP, coordinated some other way), no chargeback/dispute pattern, no device-fingerprint or behavioral signal beyond IP and rental count.

## No Push Notifications Reach Anyone

**Limitation:** The `PushDevice`/FCM mobile push delivery path has a built pipeline (mobile-bff's `pushConsumer.ts`, listening for the same `sms.received` RabbitMQ event the webhook delivery worker below now also consumes) — but nothing triggers it in production because no mobile client app exists to register a device or receive the push.
**Impact:** A user cannot be notified in real time on mobile; the web dashboard's own client-side polling is unaffected by this.
**Recommended fix:** Build the mobile app to make the existing push pipeline useful.

**Update:** Outbound webhooks (user-configured HTTP callbacks) are now implemented — see `apps/backend/src/webhooks/`. `POST /webhooks/me` (via the Profile page's "Instant SMS Webhook URL" field) registers a URL; `sms.received` events are delivered as an HMAC-SHA256-signed POST via a BullMQ-retried queue (`WEBHOOK_DELIVERY_QUEUE`, 6 attempts with exponential backoff, matching the "retry-with-backoff on non-2xx" contract this doc used to describe as unbuilt).

## No CI Pipeline

**Limitation:** Nothing runs tests/lint/build automatically on a pull request.
**Impact:** A regression can be merged without anyone running the test suite.
**Recommended fix:** See [`../08-devops/ci-cd.md`](../08-devops/ci-cd.md) — low effort given the test suite already exists and passes.

## Platform Not Yet Deployed to Production

**Limitation:** All verification has happened in a local Docker environment.
**Impact:** No real-world traffic, real payment, or production infrastructure has exercised this system yet.
**Recommended fix:** Work through [`../08-devops/deployment.md`](../08-devops/deployment.md)'s checklist before announcing a launch.
