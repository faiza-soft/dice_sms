# API Endpoints

All paths are relative to the backend root. Auth column: **Public** (no guard), **Session** (`JwtAuthGuard`, any logged-in user), **Staff+** (`StaffOrAdmin()`), **Admin** (`AdminOnly()`), **API key** (`ApiKeyGuard`), **Webhook** (gateway signature, no user auth).

## Auth (`/auth`)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/auth/signup` | Public | Create an account |
| POST | `/auth/login` | Public | Email+password (+2FA code if enabled) login |
| POST | `/auth/google` | Public | Google ID-token login/signup |
| POST | `/auth/logout` | Session | Bumps `tokenVersion`, invalidating all sessions |
| GET | `/auth/me` | Session | Current user profile |
| POST | `/auth/refresh` | Session | Re-issue a fresh token |
| POST | `/auth/api-key/regenerate` | Session | Issue a new legacy-API key (shown once) |
| POST | `/auth/forgot-password` | Public | Request a reset email |
| POST | `/auth/reset-password` | Public | Consume a reset token |
| POST | `/auth/verify-email` | Public | Consume a verification token |
| POST | `/auth/2fa/setup` | Session | Generate a TOTP secret + QR URL |
| POST | `/auth/2fa/enable` | Session | Confirm &amp; turn on 2FA |
| POST | `/auth/2fa/disable` | Session | Turn off 2FA (requires password) |
| POST | `/auth/change-password` | Session | Change your own password (requires current password); re-issues a fresh token |
| POST | `/auth/delete-account` | Session | Soft-delete the account (requires password) |

Full auth mechanics: [`authentication.md`](authentication.md).

## Rentals (`/rentals`) — all Session

| Method | Path | Body / Query | Purpose |
|---|---|---|---|
| POST | `/rentals` | `{ serviceCode, areaCode?, carrier?, maxPriceCents? }` | Rent a number |
| GET | `/rentals` | — | This user's rentals (all, not paginated) |
| GET | `/rentals/history` | `?page&limit&search` | Paginated rental history |
| POST | `/rentals/:id/cancel` | — | Cancel a `WAITING` rental |

## Bookmarks (`/bookmarks`) — all Session

| Method | Path | Body / Params | Purpose |
|---|---|---|---|
| GET | `/bookmarks` | — | This user's bookmarked service codes |
| POST | `/bookmarks` | `{ serviceCode }` | Bookmark a service |
| DELETE | `/bookmarks/:serviceCode` | — | Remove a bookmark |

Every mutation returns the caller's full bookmarked-service-code list, so the frontend never needs a separate refetch.

## Wallet (`/wallet`)

| Method | Path | Auth | Body / Query | Purpose |
|---|---|---|---|---|
| GET | `/wallet` | Session | — | Balance + last 20 transactions + `totalDepositedCents`/`totalSpentCents`/`transactionCounts` (real aggregates, not just the 20 shown) |
| GET | `/wallet/transactions` | Session | `?page&limit&search&tab` | Paginated ledger; `tab` = `deposits`\|`rentals`\|`refunds`\|`referrals` |
| POST | `/wallet/deposit` | Session | `{ amountCents, payCurrency? }` (`payCurrency`: `usdttrc20`\|`btc`, min $5) | Start a crypto deposit |
| POST | `/wallet/deposit/webhook` | Webhook | raw body, `x-nowpayments-sig` header | Gateway payment confirmation |
| POST | `/wallet/transfer` | Session | `{ toEmail, amountCents }` | Peer-to-peer balance transfer |

## Services / Content (Public reads)

| Method | Path | Purpose |
|---|---|---|
| GET | `/services` | Active service catalog with live pricing |
| GET | `/banner` | The current announcement banner (if enabled) |
| GET | `/blog` | Published blog post list |
| GET | `/blog/:slug` | One published post |
| GET | `/faq` | Active FAQ items |
| GET | `/features` | Active feature cards |
| GET | `/testimonials` | Active testimonials |
| GET | `/pages/:slug` | One static page's content |
| POST | `/suggestions` | Public "suggest a service" submission |
| POST | `/contact` | Public Contact form submission (throttled 5 req/60s) |
| GET | `/health` | Basic liveness check |

## Admin — Overview / Users / Payments / Referrals / Audit Log

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/admin/overview` | Staff+ | Dashboard stat cards (users, active rentals, today's revenue, primary provider health) |
| GET | `/admin/users` | Staff+ | Paginated user list, `?page&limit&search` |
| GET | `/admin/users/export` | Staff+ | CSV export |
| PATCH | `/admin/users/:id` | **Admin** | Balance adjust / ban / rental-limit override / role grant |
| GET | `/admin/payments` | Staff+ | Paginated transaction list |
| GET | `/admin/payments/export` | Staff+ | CSV export |
| POST | `/admin/payments/rentals/:rentalId/refund` | **Admin** | Issue a manual refund |
| GET | `/admin/referrals` | Staff+ | Referral relationships + earnings |
| GET | `/admin/audit-log` | Staff+ | Sensitive-action history |

## Admin — Catalog (Services / Providers / Suggestions)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET / POST | `/admin/services` | Admin | List / create a service |
| PATCH | `/admin/services/:id` | Admin | Edit price/active/provider mapping |
| GET | `/admin/providers` | Admin | List provider accounts |
| PATCH | `/admin/providers/:id` | Admin | Toggle active, change priority |
| GET | `/admin/suggestions` | Admin | Public suggestions queue |
| PATCH | `/admin/suggestions/:id` | Admin | Approve/reject |

## Admin — CMS (Blog / FAQ / Features / Testimonials / Pages / Banner / Contact)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET / POST | `/admin/blog` | Admin | List / create a post (slug auto-generated, `isPublished: true` by default) |
| PATCH / DELETE | `/admin/blog/:id` | Admin | Edit (incl. publish toggle) / delete |
| GET / POST | `/admin/cms/faq` | Admin | List / create an FAQ item |
| PATCH / DELETE | `/admin/cms/faq/:id` | Admin | Edit / delete |
| GET / POST | `/admin/cms/features` | Admin | List / create a feature card |
| PATCH / DELETE | `/admin/cms/features/:id` | Admin | Edit / delete |
| GET / POST | `/admin/testimonials` | Admin | List (paginated, `?page&limit&search`) / create a testimonial |
| PATCH / DELETE | `/admin/testimonials/:id` | Admin | Edit / delete |
| GET | `/admin/cms/pages` | Admin | List static pages |
| PUT | `/admin/cms/pages/:slug` | Admin | Update a static page's content |
| GET | `/admin/cms/banner` | Admin | Current banner state |
| PUT | `/admin/cms/banner` | Admin | Update the site-wide banner |
| GET | `/admin/contact-messages` | Admin | Paginated, searchable contact-message queue; filterable by New/Replied |
| POST | `/admin/contact-messages/:id/reply` | Admin | Send a real reply email (`MailService`), then mark the message Replied |

## Admin — Settings

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/admin/settings` | Admin | Site settings + admin list |
| PUT | `/admin/settings/general` | Admin | Site name / support email |
| POST | `/admin/settings/admins` | Admin | `{ email }` grants admin to an existing account; `{ email, password }` creates a brand-new, pre-verified admin account directly |
| DELETE | `/admin/settings/admins/:id` | Admin | Revoke admin |

## Legacy API (`GET /stubs/handler_api.php`) — API key only

One endpoint, dispatched by `?action=`:

| `action` | Params | Response |
|---|---|---|
| `getBalance` | — | `ACCESS_BALANCE:<dollars>` |
| `getNumber` | `service`, `areas?`, `carriers?`, `max_price?` | `ACCESS_NUMBER:<id>:<phone>` or an error code |
| `getStatus` | `id` | `STATUS_OK:<code>` \| `STATUS_WAIT_CODE` \| `STATUS_CANCEL` \| `BAD_ID` |
| `setStatus` | `id`, `status` (`8`=cancel, `6`=finish) | `ACCESS_CANCEL` \| `ACCESS_ACTIVATION` \| `ACCESS_READY` \| `BAD_STATUS` |
| `getPrices` | — | JSON string, `{ "<serviceCode>": "<price>" }` |
| *(anything else)* | — | `BAD_ACTION` |

**Not implemented on this surface:** `getExtraActivation`, `getPricesVerification`, `api/ltrs`, `setAutoRenew`, `transfer`, `info` — no code exists for these actions even though they follow the same convention family.

Full request/response detail and edge cases for the highest-risk endpoints (rentals, wallet) are in [`../02-business/features.md`](../02-business/features.md).
