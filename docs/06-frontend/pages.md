# Frontend Page Inventory

## Public (`(public)`) — 19 pages, no auth required

| Page | Route | Purpose |
|---|---|---|
| Homepage | `/` | Hero, problem→solution, how-it-works, feature pillars, live popular services, developer callout, FAQ preview, final CTA |
| Pricing | `/pricing` | Live, searchable/filterable service price table |
| Features | `/features` | Detailed feature breakdown |
| API / Developers | `/api` | sms-activate-compatible + REST API reference |
| Blog | `/blog`, `/blog/[slug]` | CMS-driven post list + individual post |
| FAQ | `/faq` | Category-based accordion |
| About | `/about` | Mission/vision |
| Contact | `/contact` | Contact form — `ContactForm.tsx` now POSTs to `/api/contact` (proxied to the backend's `POST /contact`), with a real success/error state, instead of opening a `mailto:` link |
| Status | `/status` | Live health check against the core API |
| Suggest a Service | `/suggest-service` | Public suggestion form |
| Referral Program | `/referral` | Commission/cap/window explainer + CTA |
| Privacy Policy | `/privacy-policy` | Legal |
| Terms | `/terms` | Legal |
| Login | `/login` | Email+password, Google Sign-In, 2FA step |
| Signup | `/signup` | Email+password, Google Sign-In, referral code, age gate |
| Forgot Password | `/forgot-password` | Request reset email |
| Reset Password | `/reset-password` | Set new password from a token |
| Verify Email | `/verify-email` | Confirm the signup verification link |
| Not Found | `not-found.tsx` | 404 |

## Client Dashboard (`(client)`) — 6 pages, any logged-in user

| Page | Route | Purpose | Key components / API deps |
|---|---|---|---|
| Dashboard | `/dashboard` | Rent Number flow, live stat cards, activity chart, active rentals table, recent activity | `RentNumberButton`, `DashboardStats`, `ActiveRentalsTable`, `RecentActivity` → `/api/rentals`, `/api/wallet` |
| Rentals (History) | `/history` | Searchable, paginated rental history | `HistoryClient` → `/api/rentals/history` |
| Wallet | `/wallet` | Balance/Deposited/Spent cards, Add Funds modal (deposit + transfer), tabbed transaction ledger | `WalletClient` → `/api/wallet`, `/api/wallet/transactions`, `/api/wallet/deposit`, `/api/wallet/transfer` |
| Stats | `/stats` | Total rentals, success rate, spend, most-used services, activity chart | `StatsClient` → `/api/rentals` |
| Referrals | `/referrals` | Own link, program terms, earnings | `ReferralsClient` |
| Profile | `/profile` | Account info, password, 2FA setup, API key, danger zone | `TwoFactorPanel`, `ApiKeyPanel`, `DeleteAccountPanel` |

## Admin Dashboard (`(admin)`) — 16 pages, `role: admin` or `staff`

| Page | Route | Access | Purpose |
|---|---|---|---|
| Overview | `/admin` | Staff view / Admin | Stat cards, activity feed, provider health |
| Services &amp; Pricing | `/admin/services` | Admin | Service CRUD, provider mapping |
| Providers | `/admin/providers` | Admin | Priority, active toggle, health |
| Service Suggestions | `/admin/suggestions` | Admin | Approve/reject queue |
| Users | `/admin/users` | Staff view / Admin mutate | Ban, adjust balance, role grant |
| Payments | `/admin/payments` | Staff view / Admin mutate | Transaction list, manual refund |
| Referral Payouts | `/admin/referrals` | Staff view / Admin | Relationships + earnings |
| Announcement Banner | `/admin/cms` | Admin | Site-wide banner |
| FAQ | `/admin/cms/faq` | Admin | FAQ CRUD |
| Features | `/admin/cms/features` | Admin | Feature card CRUD |
| Pages | `/admin/cms/pages` | Admin | Static page content editing |
| Blog | `/admin/cms/blog` | Admin | Rich-text editor, cover image, publish toggle |
| Contact Messages | `/admin/cms/contact` | Admin | View submitted contact-form messages, reply by real email; reply marks the message "Replied" |
| Fraud &amp; Risk | `/admin/fraud` | Admin | **Empty — Phase 2, not built** |
| Audit Log | `/admin/audit-log` | Staff view / Admin | Sensitive-action history |
| Settings | `/admin/settings` | Admin | Site settings, admin management |

## Route Protection

Every `(client)` and `(admin)` route (and every `/api/*` route) is matched by `apps/frontend/src/proxy.ts`'s middleware `config.matcher` — see [`../03-architecture/frontend-architecture.md`](../03-architecture/frontend-architecture.md) for the exact enforcement logic. Public routes have no matcher entry and are unguarded by design.
