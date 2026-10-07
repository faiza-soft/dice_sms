# Feature Documentation

Every feature below is verified against the actual backend service/controller and frontend page implementing it. Business rules referenced here are the single source of truth for feature behavior — other documents link back to this file rather than repeating it.

---

## Authentication

**Purpose:** Let a user create an account and establish an identified session.
**Actors:** Guest → User.
**Preconditions:** None for signup; a valid, unbanned account for login.
**Inputs:** Email + password (signup/login), or a Google ID token (OAuth), optionally a 6-digit TOTP code if 2FA is enabled.
**Process:** Password is hashed with argon2. On success, a JWT (7-day expiry, carries `sub`, `email`, `role`, `tokenVersion`) is issued and stored in an httpOnly `odosms_token` cookie. Google sign-in verifies the ID token server-side and finds-or-creates the account by the Google-verified email.
**Business rules:** A banned account (`isBanned: true`) cannot log in. If 2FA is enabled, login without a valid TOTP code fails with `TWO_FACTOR_REQUIRED`. Logging out (or a password reset) bumps `User.tokenVersion`, which instantly invalidates every previously-issued token for that account — no session store needed.
**DB entities:** `User`, `PasswordResetToken`, `EmailVerificationToken`.
**APIs:** `POST /auth/signup`, `POST /auth/login`, `POST /auth/google`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/refresh`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `POST /auth/verify-email`, `POST /auth/2fa/setup|enable|disable`.
**Frontend screens:** `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify-email`, 2FA panel on `/profile`.
**Success behavior:** Session cookie set, redirect to `/dashboard` (or `/admin` for admin/staff).
**Error behavior:** `401 Invalid email or password`; `401 TWO_FACTOR_REQUIRED` (frontend then shows a code-entry step, not a generic error).
**Permissions:** Public (unauthenticated) except `/auth/me`, `/auth/logout`, 2FA endpoints, which require a valid session.
**Edge cases:** A stale token issued before a `tokenVersion` bump passes the frontend's lightweight edge check (`proxy.ts`, no DB round-trip) but is rejected by the backend's `JwtStrategy` (which does check the DB) — the user sees protected pages load but API calls 401 until they log in again.

---

## Rental (Rent a Number)

**Purpose:** The platform's core transaction — rent a phone number for a specific service and receive a verification code.
**Actors:** User (via dashboard or API key).
**Preconditions:** Sufficient balance is *not* checked at creation (see business rule below); account not banned; fewer than the account's `rentalLimit` (default 20) active rentals.
**Inputs:** `serviceCode`, optional `areaCode`, `carrier`, `maxPriceCents`.
**Process:** `ProviderRouterService` selects an active provider account by priority, requests a number from it, and creates a `Rental` row with status `WAITING`. A background worker (`RentalPollingProcessor`) polls the provider for that rental's status every 3 seconds. When a code arrives, the rental moves to `RECEIVED`, the price is deducted from the user's balance, a `Transaction` (`RENTAL_CHARGE`) is written, and — if the renting user was referred within the last 40 days — a `REFERRAL_COMMISSION` transaction is credited to their referrer.
**Business rules:** Balance is **not** debited at creation — only on `RECEIVED`. If nothing arrives within the rental's expiry window (service-specific, default derived from `Service.rentMinutes`), the rental auto-expires with zero charge. `maxPriceCents`, if set, rejects the rental with `MAX_PRICE_EXCEEDED` rather than renting above the caller's stated ceiling.
**DB entities:** `Rental`, `Service`, `ProviderAccount`, `ProviderServiceMap`, `SmsCode`, `Transaction`, `Referral`.
**APIs:** `POST /rentals`, `GET /rentals`, `GET /rentals/history`, `POST /rentals/:id/cancel` — plus the legacy `getNumber`/`getStatus`/`setStatus` actions on `GET /stubs/handler_api.php`.
**Frontend screens:** `/dashboard` (rent + active rentals table), `/history` (full history).
**Success behavior:** `201` with the rental's id, service name, phone number, cost, and expiry.
**Error behavior:** `NOT_ENOUGH_BALANCE`, `BAD_SERVICE` (unknown/inactive service), `MAX_PRICE_EXCEEDED`, `TOO_MANY_ACTIVE_RENTALS` — each a distinct, predefined reason, never a raw provider/system error.
**Permissions:** Any authenticated, unbanned user; also reachable via API key on the legacy surface.
**Edge cases:** A provider failure at creation time is caught and surfaces as `NO_NUMBERS` on the legacy API rather than a 500; a concurrent-rental race that would exceed `rentalLimit` is rejected at the database level, not just in application code.

---

## Wallet — Deposit

**Purpose:** Let a user add funds to their balance.
**Actors:** User.
**Preconditions:** Amount ≥ the platform minimum ($5).
**Inputs:** `amountCents`, `payCurrency` (`usdttrc20` or `btc`).
**Process:** `WalletService.createDeposit` calls the NOWPayments gateway to create a payment, storing a `PendingDeposit` (status `WAITING`). The gateway later posts a signed webhook (`POST /wallet/deposit/webhook`); once its HMAC-SHA512 signature is verified and status is `finished`, the balance is credited and a `DEPOSIT` transaction is written.
**Business rules:** A webhook that arrives more than once (normal for gateway retries) never double-credits — an already-`FINISHED` `PendingDeposit` is not reprocessed.
**DB entities:** `PendingDeposit`, `Transaction`, `User.balanceCents`.
**APIs:** `POST /wallet/deposit`, `POST /wallet/deposit/webhook` (gateway-only, no user auth — authenticated by HMAC signature instead).
**Frontend screens:** `/wallet` — "Add Funds" modal (preset/custom amount, USDT/BTC selector).
**Success behavior:** Returns a pay address/amount for the user to send to; balance updates once the webhook lands.
**Error behavior:** Missing/invalid HMAC signature → `401 Unauthorized`, webhook silently ignored (not retried by us, relies on the gateway's own retry).
**Permissions:** Any authenticated user (the create-deposit call); the webhook itself is unauthenticated by session, authenticated by signature.
**Edge cases:** Card and PayPal are presented in the UI as disabled "Coming Soon" options — selecting them is not possible; only `usdttrc20`/`btc` are accepted server-side (`class-validator` `@IsIn`).

## Wallet — Transfer

**Purpose:** Move balance from one user to another.
**Process:** Atomic database transaction — debit sender, credit recipient (found by email), two `Transaction` rows (`TRANSFER_OUT`/`TRANSFER_IN`).
**Business rules:** Sender must have `transfersEnabled` (off by default), cannot send to self, must have sufficient balance — enforced with a conditional `UPDATE ... WHERE balanceCents >= amount` so two concurrent transfers can't both pass a stale balance check.
**APIs:** `POST /wallet/transfer`.
**Error behavior:** `TRANSFERS_DISABLED`, `CANNOT_TRANSFER_TO_SELF`, `NOT_ENOUGH_BALANCE`, `404 Recipient not found`.
**Known gap:** no code path anywhere (no self-service toggle, no admin control) ever sets `transfersEnabled` to `true` — verified by search. The feature is fully built and tested (see [`../09-testing/testing.md`](../09-testing/testing.md)) but **unreachable by any real user today**. See [`../11-maintenance/known-limitations.md`](../11-maintenance/known-limitations.md).

---

## Referral Program

**Purpose:** Reward existing users for bringing in new ones.
**Actors:** Referrer (existing user), Referred (new signup).
**Preconditions:** Signup includes a valid `referralCode`.
**Process:** A `Referral` row links referrer → referred at signup. On every `RENTAL_CHARGE` against the referred user within 40 days of their signup, the referrer is credited 5% of that charge as a `REFERRAL_COMMISSION` transaction, up to a $1,000 lifetime cap for that referral relationship.
**DB entities:** `Referral`, `User.referralCode`/`referredById`, `Transaction`.
**APIs:** Referral attribution happens inside `POST /rentals` (rental creation flow); earnings are read via `GET /wallet` (transaction history) and the admin's `GET /admin/referrals`.
**Frontend screens:** `/referrals` (own link + earnings), `/admin/referrals` (payout oversight).
**Business rules:** No commission after the 40-day window or past the $1,000 cap; commission is only ever a percentage of an actually-charged rental, never of a deposit or a failed rental.

---

## Admin — Users

**Purpose:** Operational control over user accounts.
**Actors:** Admin (full), Staff (read-only).
**Process:** Search/paginate users; adjust balance (writes both a `Transaction` and an `AdminAuditLog` entry); ban/unban; override `rentalLimit`; grant/revoke `admin`/`staff` role.
**APIs:** `GET /admin/users`, `GET /admin/users/export` (CSV), `PATCH /admin/users/:id`.
**Frontend screens:** `/admin/users`.
**Permissions:** `AdminOnly()` for the mutating `PATCH`; `StaffOrAdmin()` for the read `GET`s.

## Admin — Services &amp; Pricing

**Purpose:** Control the retail service catalog and pricing.
**Process:** Create/edit a `Service` (name, code, retail price), map it to a `ProviderAccount` with that provider's wholesale cost.
**APIs:** `GET/POST /admin/services`, `PATCH /admin/services/:id`.
**Business rules:** Wholesale cost is never exposed to end users; only used for the admin's own margin visibility.

## Admin — Providers

**Purpose:** Manage which wholesale SMS suppliers are active and in what priority order.
**Process:** Toggle `isActive`, set `priority` (lower tried first) per `ProviderAccount`.
**APIs:** `GET /admin/providers`, `PATCH /admin/providers/:id`.
**Business rules:** `ProviderRouterService` reads this live — toggling a provider inactive here immediately stops new rentals from routing to it.

## Admin — Payments

**Purpose:** Oversight of every transaction, and manual refunds.
**Process:** Filterable transaction list; CSV export; issue a manual `RENTAL_REFUND` against a specific rental (guarded against double-refunding via `Rental.refundedAt`).
**APIs:** `GET /admin/payments`, `GET /admin/payments/export`, `POST /admin/payments/rentals/:rentalId/refund`.

## Admin — CMS (Blog, FAQ, Features, Pages, Banner)

**Purpose:** Let non-engineers publish and edit site content without a deploy.
**Process:** Blog posts get a server-generated slug (from title, collision-safe) and are published immediately by default; a toggle takes a post down without deleting it. FAQ/Features are simple ordered CRUD lists with an active flag. Static pages (About, Terms, Privacy) and the site-wide announcement banner are single-row-per-slug/-singleton content blocks.
**APIs:** `admin/blog`, `admin/cms/faq`, `admin/cms/features`, `admin/cms/pages`, `admin/cms` (banner) — all `AdminOnly()`.
**Frontend screens:** `/admin/cms/*`; public-facing at `/blog`, `/faq`, `/features`, `/about`, `/terms`, `/privacy-policy`.

## Contact Messages

**Purpose:** Let a site visitor reach support, and let an admin/staff reply without leaving the platform.
**Actors:** Guest (submits), Admin (replies).
**Preconditions:** None to submit.
**Inputs:** `email`, `message` (public submission, max 5000 chars); `reply` text (admin).
**Process:** The public Contact form (`ContactForm.tsx`) posts to `POST /contact`, which creates a `ContactMessage` row — no `mailto:` link involved anymore. An admin reviews the queue at `/admin/cms/contact` (`AdminContactMessagesClient.tsx`) and replies via `POST /admin/contact-messages/:id/reply`, which sends a real email through `MailService` (Postmark, falling back to Resend) **before** the row is updated with `adminReply`/`repliedAt`/`repliedByAdminId` — a failed send is never recorded as a successful reply.
**Business rules:** "New" vs "Replied" status is derived from `repliedAt IS NULL`/`IS NOT NULL` — there's no separate status enum to drift out of sync with whether a reply was actually sent.
**DB entities:** `ContactMessage`.
**APIs:** `POST /contact` (public, throttled to 5 requests/60s), `GET /admin/contact-messages` (paginated, searchable, filterable by New/Replied), `POST /admin/contact-messages/:id/reply`.
**Frontend screens:** Public Contact page (`ContactForm.tsx`); `/admin/cms/contact` (new "Contact Messages" admin sidebar entry).
**Success behavior:** Public submit returns `{ ok: true }`; admin reply sends the email and returns the updated row.
**Error behavior:** A mail-send failure throws before the row is touched, so the message stays "New" rather than silently being marked replied.
**Permissions:** `POST /contact` is public (no auth); both admin endpoints are `AdminOnly()`.

---

## Legacy API (sms-activate/DaisySMS-compatible)

**Purpose:** Let existing automation scripts, written against the sms-activate/DaisySMS query-string convention, work against this platform by only changing the base URL and key.
**Actors:** Developer/reseller.
**Preconditions:** A valid `api_key` (generated once from `/profile`, only its hash stored server-side afterward).
**Process:** A single `GET /stubs/handler_api.php?action=...` endpoint dispatches on the `action` query parameter to `getBalance`, `getNumber`, `getStatus`, `setStatus`, `getPrices` — each a thin translation layer over `RentalsService`/`ServicesService`, returning the sms-activate-style plain-text response format (e.g. `ACCESS_NUMBER:<id>:<phone>`, `STATUS_OK:<code>`).
**Business rules:** This surface never accepts a JWT; `JwtAuthGuard`-protected routes never accept an `api_key` — the two auth mechanisms are fully separate by design.
**Not implemented on this surface:** `getExtraActivation` (requesting a second code on an already-used number) and `api/ltrs`/`setAutoRenew` (long-term rental management) — no code exists for either.
