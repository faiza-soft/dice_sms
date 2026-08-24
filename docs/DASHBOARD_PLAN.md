# odoSMS — Client & Admin Dashboard Plan

Covers `apps/frontend/src/app/(client)` and `apps/frontend/src/app/(admin)`. Public site pages live in `WEBSITE_PLAN.md`.

Tags: **MVP** (2-week launch) / **Phase 2** (post-launch, see `PROJECT_PLAN.md`).

---

# PART A — Client Dashboard `(client)`

## A1. SMS Verifications — `/dashboard` — **MVP**

The core page — everything DaisySMS's main screen did.

| Section | Content |
|---|---|
| Rent Number panel | Service search/select (typeahead over the catalog), live price display |
| Advanced options (collapsible) | Area code(s), carrier filter, specific number pattern, duration (short-term MVP; long-term/LTR toggle appears once Phase 2 ships) |
| Renting cost + CTA | Computed cost, "Rent Number" button |
| Rented Numbers table | ID, Service, Phone, Code (live, poll-updated), Cost, Status badge (Waiting/Received/Cancelled), countdown timer, actions (Cancel; Keep/Finish/Extra-activation land in Phase 2 once LTR ships) |
| Empty state | "Select a service to rent a number" prompt when nothing is active |
| Link out | "View Number History" → `/history` |

## A2. Rental History & Stats — `/history` — **MVP**

| Section | Content |
|---|---|
| Tab: Rentals | Filterable/searchable table — ID, Service, Phone, Price, Code, Date, Expires At; paginated |
| Tab: Stats | Day-wise aggregate — Service, Count, Total $, Average $ |

## A3. Wallet — `/wallet` — **MVP**

| Section | Content |
|---|---|
| Balance card | Current balance, prominent |
| Tab: Deposit | Crypto payment gateway widget (QR + address, or hosted checkout redirect) |
| Tab: Transfer | Email + amount fields, confirmation dialog, "disable transfers" safety toggle — *Phase 2: enabling transfer via API key lives in Profile, not here* |
| Tab: Payment History | Description, Amount, Date, running Balance, "Invoice" button → modal (company name/address/EIN) generating a PDF |

## A4. Referrals — `/referrals` — **Phase 2**

| Section | Content |
|---|---|
| Referral link | Unique link with copy button |
| Program terms | 5% commission, $1,000 cap/referral, 40-day attribution — short summary + link to the public `/referral` marketing page |
| Earnings table | Date, Earnings; referred-users count |

## A5. Profile & Security — `/profile` — **MVP** (some rows Phase 2 as noted)

| Section | Content |
|---|---|
| Account info | Email display, "Change password" link |
| Security | Rental limit indicator (e.g. 0/20), "New login-IP confirmation" toggle |
| API access | API key display + regenerate button (needed at MVP — the public API's `getBalance`/`getNumber`/`getStatus` ship in the 2-week plan) |
| *Phase 2 additions* | Webhook URL config + test button; "Enable transfers via API key" toggle |

---

# PART B — Admin Dashboard `(admin)`

## B1. Overview — `/admin` — **MVP**

| Section | Content |
|---|---|
| Stat cards | Total users, active rentals right now, today's revenue, primary provider's live balance |
| Recent activity feed | Latest rentals/signups/deposits |
| Provider health widget | Primary/secondary provider status at a glance (full detail lives on `/admin/providers`) |

## B2. Services & Pricing — `/admin/services` — **MVP**

| Section | Content |
|---|---|
| Services table | Name, Code, Price, Active/Inactive toggle; (LTR daily price + Multiple-SMS columns appear once Phase 2 ships) |
| Add/Edit service | Modal form — name, code, base price, provider mapping |
| Provider-cost mapping | Per service: which provider fulfills it, wholesale cost, computed margin |
| *Phase 2* | "Suggested Services" review queue (approve/decline user-submitted suggestions from the public site) |

## B3. Users — `/admin/users` — **MVP**

| Section | Content |
|---|---|
| Users table | Email, balance, rental limit, status, signup date; search/filter |
| User detail view | Manual balance adjustment, ban/unban, rental-limit override, activity/audit log |

## B4. Providers — `/admin/providers` — **MVP**

Even with one live provider at launch, this page exists from day one because the multi-provider architecture is a hard requirement (see `ARCHITECTURE_DECISIONS.md` ADR-003), not an afterthought.

| Section | Content |
|---|---|
| Provider accounts | SMS-Man / 5sim / GrizzlySMS — name, live balance, priority order, health status, active toggle |
| Manual failover | Force-switch primary provider (for incident response before automated failover is fully proven) |

## B5. Payments — `/admin/payments` — **MVP**

| Section | Content |
|---|---|
| Transactions table | All deposits, transfers, rental charges — filterable by user/date/type |
| Manual adjustment tool | Correct a balance with an audit-logged reason |
| Invoice records | Lookup/reprint any invoice issued to a user |

## B6. Fraud & Risk — `/admin/fraud` — **Phase 2**

| Section | Content |
|---|---|
| Suspicious-pattern alerts | Multi-accounting, referral self-abuse, unusual rental velocity |
| Chargeback/dispute tracker | (relevant once card payments are added) |

*MVP fallback*: basic ban/adjust capability already exists in `/admin/users` — this page adds the automated detection layer on top.

## B7. Referral Payouts — `/admin/referrals` — **Phase 2**

| Section | Content |
|---|---|
| Earnings table | Per-referrer totals, pending vs. paid |
| Abuse review queue | Flagged self-referrals awaiting a ban decision |

## B8. Content (CMS) — `/admin/cms` — **Phase 2** *(one lightweight piece ships at MVP — see below)*

| Section | Content |
|---|---|
| Announcement banner | **MVP-lite**: a single text field + on/off toggle for a site-wide banner (the DaisySMS shutdown-notice pattern) — cheap to build, high value for incident/maintenance comms |
| Static page editor | Features/FAQ/About page content — Phase 2 |
| News/blog | Phase 2 |

## B9. Settings — `/admin/settings` — **MVP** (minimal)

| Section | Content |
|---|---|
| Admin team | Invite additional admin users, assign the `admin` role (ties into the JWT role claim `middleware.ts` already checks) |
| General | Site name, support email/contact defaults |
| *Phase 2* | Dynamic pricing engine configuration (global margin %, surge rules) |

---

## Route inventory

```
(client)/
├── dashboard/page.tsx    /dashboard    MVP
├── history/page.tsx      /history      MVP
├── wallet/page.tsx        /wallet       MVP
├── referrals/page.tsx    /referrals    Phase 2
└── profile/page.tsx      /profile      MVP

(admin)/admin/
├── page.tsx               /admin              MVP
├── services/page.tsx      /admin/services     MVP
├── users/page.tsx         /admin/users        MVP
├── providers/page.tsx     /admin/providers    MVP
├── payments/page.tsx      /admin/payments     MVP
├── fraud/page.tsx         /admin/fraud        Phase 2
├── referrals/page.tsx     /admin/referrals    Phase 2
├── cms/page.tsx           /admin/cms          Phase 2 (banner toggle: MVP-lite)
└── settings/page.tsx      /admin/settings     MVP
```
