# 11 — UI/UX & Screen Documentation

Companion documents: `28-admin-dashboard.md` (admin screens in detail), `29-client-dashboard.md` (client screens in detail). This document is the full screen inventory and cross-cutting UI conventions.

## 11.1 Screen Inventory

Route groups match the three audiences defined in `04-user-roles-permissions.md` (ADR-002 — one Next.js app, not three separate apps).

### Public — `(public)` route group, no auth required

| Route | Purpose | Status |
|---|---|---|
| `/` | Landing page | Implemented |
| `/features` | Feature marketing page | Implemented |
| `/pricing` | Pricing marketing page | Implemented |
| `/faq` | FAQ page | Implemented |
| `/about` | About page | Implemented |
| `/contact` | Contact page | Implemented |
| `/terms`, `/privacy-policy` | Legal pages | Implemented |
| `/api` | Legacy-API developer documentation page | Implemented |
| `/login`, `/signup` | Auth entry screens | Implemented |
| `/forgot-password`, `/reset-password` | Password-reset UI | **Stub only** — no backend flow exists (Clarification C-10 in `10-authentication-authorization.md`); the forms render but submitting them has no effect. |
| `/referral` | Public referral-program landing | **Stub only** — Phase 2, referral system not enforced (`03-business-logic.md` §3.9). |
| `/status` | Public system-status page | **Stub only** — no real uptime/incident data source wired. |

### Client — `(client)` route group, requires authenticated `USER` or `ADMIN`

| Route | Purpose | Status |
|---|---|---|
| `/dashboard` | Core screen — rent a number, live rental table | Implemented — see `29-client-dashboard.md` |
| `/wallet` | Balance, deposit, transfer, transaction history | Implemented |
| `/history` | Full rental history | Implemented |
| `/profile` | Account details, API key regeneration | Implemented |
| `/referrals` | Referral link + earnings | **Stub only** — Phase 2 |

### Admin — `(admin)` route group, requires `role === 'admin'`

| Route | Purpose | Status |
|---|---|---|
| `/admin` | Overview dashboard | Implemented — see `28-admin-dashboard.md` |
| `/admin/users` | User management | Implemented |
| `/admin/services` | Service catalog management | Implemented |
| `/admin/providers` | Provider account management | Implemented |
| `/admin/payments` | Transaction ledger view | Implemented |
| `/admin/cms` | Site-wide announcement banner | **Stub only** — MVP-lite scope note in the page itself defers the full editor to Phase 2 |
| `/admin/fraud` | Fraud/anomaly monitoring | **Stub only** — no backend detection exists (§14.13) |
| `/admin/referrals` | Referral program admin | **Stub only** — Phase 2 |
| `/admin/settings` | Platform settings | **Stub only** — no backend settings entity exists |

**Note on stub pages**: each stub page renders a heading and a one-line explanation of its deferred status directly in the UI (not a broken/blank page) — this was a deliberate implementation choice so the navigation structure for the full planned product is visible without presenting unfinished functionality as working.

## 11.2 Route Access Control (UI layer)

`apps/frontend/src/proxy.ts` redirects unauthenticated users away from `(client)`/`(admin)` routes to `/login`, and redirects non-admin authenticated users away from `(admin)` routes. This is a UX convenience only — the real authorization boundary is the backend (`10-authentication-authorization.md` §10.4).

## 11.3 Design System / Visual Conventions

- Dark theme, single visual language shared across all three route groups (no separate admin vs. client visual identity — reflects ADR-002's "one app" decision at the UI level too).
- Tailwind CSS utility classes throughout; no separate component library (no MUI/Chakra/etc.) — components are hand-built in `apps/frontend/src/components/`.
- No dedicated design tool artifact (Figma, etc.) exists for this project — the implemented UI **is** the design of record. **Clarification Required (C-19)**: confirm whether a formal design-file deliverable is required, or the shipped UI stands as the specification.

## 11.4 Responsive Behavior

Layouts use Tailwind's responsive utility breakpoints; mobile-first patterns are used on the public marketing pages and the dashboard. No dedicated mobile app exists — `apps/mobile-bff` is a backend-for-frontend service only, not a mobile client (see `06-system-architecture.md` §6.2 for the distinction).

## 11.5 Accessibility

No formal accessibility audit (WCAG conformance level, screen-reader testing) has been performed. **Clarification Required (C-20)**: confirm whether a specific accessibility standard is a launch requirement.

## 11.6 Error & Empty States

- Form validation errors surface inline, sourced from the backend's `400` validation responses (matching the DTOs in `09-api-documentation.md`).
- The dashboard's rental table and wallet history render an explicit empty state ("no active rentals" / "no transactions yet") rather than a blank area, when the underlying list is empty.
