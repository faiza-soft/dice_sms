# Known Limitations

Stated plainly, with impact and a recommended path forward for each.

## ~~Peer-to-Peer Wallet Transfer Is Unreachable~~ (fixed)

Sending balance was gated by `User.transfersEnabled` (default `false`) with nothing to ever set it `true` — a self-service toggle now exists on the Profile page's "Wallet & Transfers" card (`PATCH /auth/transfers-enabled`), and the admin user-adjust flow can set it directly too.

## ~~Email Delivery Requires Manual Gmail Setup, or Silently Falls Back~~ (Postmark added, Gmail replaced with Resend)

`MailService` now tries Postmark first (`POSTMARK_SERVER_TOKEN`/`POSTMARK_FROM_EMAIL`), falling back to Resend (`RESEND_API_KEY`/`RESEND_FROM_EMAIL`), then to the dev-only log line — see `mail.service.ts`. Both still need a real account and a verified Sender Signature/domain before they actually send anything; until one of these pairs is set, the log-fallback behavior below is unchanged.

## No Automated (Scheduled, Offsite) Backups Yet

**Limitation:** `scripts/backup-db.sh`/`restore-db.sh` now exist and are tested (dump → restore → row counts verified), but nothing schedules the backup script or copies its output off the database's own host — both need a hosting decision that hasn't been made.
**Impact:** A database loss or corruption event still has no recovery path today beyond whatever the hosting platform itself might provide — the scripts are a ready mechanism, not a running safety net, until they're actually wired up.
**Recommended fix:** See [`../08-devops/backup-recovery.md`](../08-devops/backup-recovery.md) — once hosting is decided, schedule `backup-db.sh` and add an offsite copy step; treat as blocking before handling real user funds.

## ~~Long-Term Rental Not Implemented~~ (built)

`LtrBillingCron` (`apps/backend/src/rentals/ltr-billing.cron.ts`, hourly) now bills every `isLtr` rental a day at a time: charges another 24h and pushes `expiresAt` forward when `autoRenew` is on and the balance covers it, otherwise lets it lapse to `EXPIRED`. Race-safe against overlapping cron ticks / multiple replicas (claims the billing cycle via a conditional `updateMany` before charging, same pattern `WalletService`'s transfer/deposit guards use).

## ~~No Multi-Provider Failover in Practice~~ (Tell A Bot now a real, live second provider)

Durian RCS and Tell A Bot are both real, active `ProviderAccount`s in dev today (~2850 and ~770 mapped services respectively), with every multi-provider product (e.g. "Facebook") represented as sibling `Service` rows sharing a `familyKey` — see `docs/COMPLETE_SOFTWARE_DOCUMENTATION.md` §24.6's 2026-11-18 update. Failover between them is exercised by real rentals, not just `RentalsService`'s tests.

## Tell A Bot's "Unlimited" Catalog Entry Is Unmapped

**Limitation:** Tell A Bot's live catalog reports a $0.00 short-term wholesale cost for one entry (`Unlimited`) — `shortTermAvailable`/`wholesaleCostCents` are both 0, while `ltrWholesaleCostCents` is populated ($27.00), suggesting it's actually a long-term-only offering that the catalog represents oddly rather than a genuinely free service. `CreateServiceDto.providerCostCents` requires a positive value, so it was deliberately left unmapped (2026-11-18) rather than faked with a placeholder cost.
**Impact:** This one Tell A Bot service isn't purchasable through odoSMS; every other catalog entry (770 of 771) is.
**Recommended fix:** A human pricing decision on what "Unlimited" actually is and what it should cost — then map it through the normal Add Service flow like any other entry.

## ~~No Fraud/Risk Automation~~ (basic flagging built)

`FraudDetectionCron` (`apps/backend/src/admin/fraud-detection.cron.ts`, hourly) now flags three patterns for admin review at `/admin/fraud` — shared signup IPs across accounts, users creating an unusually high number of rentals in an hour (`RENTAL_VELOCITY_THRESHOLD = 20` in an hour), and a referrer with an unusually high number of referred signups in a day (`REFERRAL_VELOCITY_THRESHOLD = 5` in 24h) — the last one is deliberately independent of signup IP, so a ring signing up through different IPs/VPNs/devices still gets caught by the one thing it can't vary away, the referrer's own code. **Flag only, by design — nothing here auto-bans**; an admin reviews each `FraudFlag` at `/admin/fraud` and either dismisses it or goes to Users to actually ban, same as any other manual decision. Idempotent (never creates a second OPEN flag for the same user+pattern). The self-referral guard from earlier (`auth.service.ts`'s `signup()` skipping the `Referral` row on a matching signup IP) is a separate, narrower check on the same `User.signupIp` data — it acts automatically (withholds commission) rather than flagging, since withholding money nobody's received yet carries none of auto-ban's risk.

Real gaps still open: no chargeback/dispute pattern, no device-fingerprint or behavioral signal beyond IP/rental/referral count, and REFERRAL_VELOCITY's threshold (5/24h) hasn't been tuned against any real traffic — it's a reasoned starting guess, not a validated one.

## No Push Notifications Reach Anyone

**Limitation:** The `apps/mobile-bff` scaffold that had a FCM push pipeline (listening for the same `sms.received` RabbitMQ event the webhook delivery worker below also consumes) was removed as unused — no mobile client app ever existed to register a device or receive the push. `PushDevice` in `schema.prisma` was fully orphaned afterward and has since been dropped (migration `20260912111529_drop_push_device`).
**Impact:** A user cannot be notified in real time on mobile; the web dashboard's own client-side polling is unaffected by this.
**Recommended fix:** Rebuild the mobile app + its own backend-for-frontend from scratch if/when that becomes a real commitment — nothing from the old scaffold remains to build on.

**Update:** Outbound webhooks (user-configured HTTP callbacks) are now implemented — see `apps/backend/src/webhooks/`. `POST /webhooks/me` (via the Profile page's "Instant SMS Webhook URL" field) registers a URL; `sms.received` events are delivered as an HMAC-SHA256-signed POST via a BullMQ-retried queue (`WEBHOOK_DELIVERY_QUEUE`, 6 attempts with exponential backoff, matching the "retry-with-backoff on non-2xx" contract this doc used to describe as unbuilt).

## ~~No CI Pipeline~~ (built)

`.github/workflows/ci.yml` now runs typecheck + lint + test (backend) and typecheck + lint + build (frontend) on every pull request and every push to `main` — see [`../08-devops/ci-cd.md`](../08-devops/ci-cd.md).

## Crypto Deposit Flow — Remaining Gaps

The deposit path (`WalletService.handleDepositWebhook` + `MerchantGatewayGateway`) was exercised end-to-end against a mock gateway. Fixed as a result: the balance is now credited from the **invoice amount**, not the figure echoed in the webhook (a mismatch is logged, a large one fails the deposit — previously a webhook claiming any amount was credited verbatim); an empty/truncated signed webhook body now returns a clean 400 instead of an unhandled 500; an unrecognised gateway status is logged instead of silently treated as "waiting".

**Still open:**
- **No "deposit confirming" state in the UI.** `WAITING`/`CONFIRMING` `PendingDeposit` rows aren't surfaced anywhere — the Wallet page's Deposits tab only lists completed `DEPOSIT` transactions, and the gateway `returnUrl` is bare (`/wallet`, no marker). After paying on the hosted checkout the user sees the normal page with no indication their payment registered, until the webhook credits it (minutes, for crypto confirmations).
- **No maximum deposit amount** (`@Min(500)` only) and **no per-user cap on concurrent `WAITING` deposits** — `POST /wallet/deposit` has only the app-wide throttle, so one account can create many pending rows / gateway invoices; the 24h `PendingDepositExpiryCron` is the only cleanup.
- **Refund-after-credit isn't reconciled** — a `refunded` webhook arriving after a deposit was already credited maps to `FAILED` but does not claw back the balance (noted in `merchant-gateway.gateway.ts`).
- The Add Funds modal shows "0% Fee" / "Processing Fee: $0.00"; the upstream processor (CoinGate, via our gateway) does take a fee.

## Several Admin Panel Delete/Revoke Actions Have No Confirmation Dialog

**Limitation:** Delete/revoke actions on the Services, Blog, FAQ, and Features admin pages, and revoking another admin's access on the Settings page, fire immediately with no confirmation dialog — unlike the Providers page, which does confirm before deleting. Found in a 2026-09-22 line-by-line code review.
**Impact:** A misclick deletes content or revokes another admin's access with no confirmation step to catch it.

## Deleting the Last Item on a Paginated Admin List's Last Page Leaves an Empty Page

**Limitation:** Deleting the last remaining item on the last page of any paginated admin list — including the Rentals and Active Rentals views — doesn't step the view back to the previous page; the page is left showing zero rows instead. Found in a 2026-09-22 line-by-line code review.
**Impact:** Looks like the list failed to load, until the admin manually changes page.

## Staff-Role Admins See Interactive Buttons on Pages They Can't Mutate

**Limitation:** Staff-role admin accounts can reach the Services, Providers, Fraud, all Content management, and Settings admin pages directly by URL, and see fully-interactive Add/Edit/Delete buttons there. The backend correctly rejects the mutation, but the buttons aren't hidden for staff the way they are on the Users and Payments pages. Found in a 2026-09-22 line-by-line code review.
**Impact:** A staff user can attempt an action that then silently fails (backend rejection with no explanatory UI), rather than never seeing the option in the first place.

## Platform Not Yet Deployed to Production

**Limitation:** All verification has happened in a local Docker environment.
**Impact:** No real-world traffic, real payment, or production infrastructure has exercised this system yet.
**Recommended fix:** Work through [`../08-devops/deployment.md`](../08-devops/deployment.md)'s checklist before announcing a launch.
