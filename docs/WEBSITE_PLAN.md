# odoSMS — Public Website Plan (`apps/frontend/src/app/(public)`)

Scope: every page under the `(public)` route group — the marketing site + auth entry points. Client dashboard (`(client)`) and admin dashboard (`(admin)`) are covered separately in `REQUIREMENTS.md`, not here.

Each page is tagged:
- **MVP** — must exist for the 2-week launch (see `PROJECT_PLAN.md` Slide/Phase "2-Week MVP")
- **Phase 2** — real page, but ships after launch, not blocking it

---

## 1. Home / Landing — `/` — **MVP**

| Section | Content |
|---|---|
| Header/Nav | Logo, links: Features, Pricing, API, Login, **Sign Up** (primary CTA button) |
| Hero | Headline ("Rent a number. Get the code. Done."), subheadline, primary CTA ("Get Started"), a stylized dashboard mockup visual |
| Trust bar | Small stat row: number of services supported, "pay only on successful delivery", uptime/reliability note |
| How It Works | 4-step visual: search service → rent number → receive code live → balance debited only on success |
| Feature highlights | Short grid of 4–6 cards: short/long-term rentals, wallet & crypto payments, public API, security controls |
| Popular services preview | Small icon grid (8–12 well-known services) with starting prices, links to `/pricing` |
| Pricing teaser | "Starting from $0.05" + link to full `/pricing` |
| Developer callout | One section pointing power users to `/api` |
| FAQ preview | 3–4 accordion items, link to full `/faq` |
| Final CTA | Sign-up banner |
| Footer | Company (About, Contact, Privacy, Terms) + Product (Pricing, Features, API) + Support (Contact, Telegram) + copyright |

---

## 2. Pricing — `/pricing` — **MVP**

| Section | Content |
|---|---|
| Header | "Simple, pay-per-use pricing" |
| Search/filter | Live search box to find a specific service's price (client-side filter over the catalog fetched from the backend) |
| Price table | Service name, price, (LTR daily price + "multiple SMS" icon once Phase 2 LTR ships) |
| Dynamic pricing note | Short callout explaining prices move with demand — links to a short explainer, doesn't need its own page at MVP |
| CTA | "Sign up to get started" |

---

## 3. Login — `/login` — **MVP** *(already stubbed)*

| Section | Content |
|---|---|
| Form | Email + password, "Forgot password?" link, submit |
| Switch | "Don't have an account? Sign up" link to `/signup` |
| Redirect handling | Honors the `?redirect=` query param set by `middleware.ts` so a user bounced from `/dashboard` lands back there after login |

---

## 4. Sign Up — `/signup` — **MVP** *(already stubbed)*

| Section | Content |
|---|---|
| Form | Email, password, confirm password, referral code (optional, pre-filled if arriving via a `?ref=` link — Phase 2 once referrals ship, but the field can exist earlier) |
| Terms checkbox | "I agree to the Terms & Privacy Policy" linking to both pages, age-gate (13+) confirmation |
| Switch | "Already have an account? Log in" link |

---

## 5. Forgot Password — `/forgot-password` — **MVP**

| Section | Content |
|---|---|
| Form | Email input, submit → "check your email" confirmation state |

## 6. Reset Password — `/reset-password` — **MVP**

| Section | Content |
|---|---|
| Form | New password + confirm, reads a reset token from the URL query |

---

## 7. Contact / Support — `/contact` — **MVP**

| Section | Content |
|---|---|
| Contact options | Support email, link to live chat widget, Telegram community link |
| Contact form | Name, email, message, submit |

---

## 8. Privacy Policy — `/privacy-policy` — **MVP**

Standard sections (content to be drafted with legal review, structure mirrors the industry-standard shape referenced in `REQUIREMENTS.md`): Introduction, Consent, Information We Collect, How We Use Your Information, Log Files, Cookies & Web Beacons, Children's Information, Contact Us.

## 9. Terms & Conditions — `/terms` — **MVP**

Standard sections: Modification of Terms, Prohibited Activities, Accounts, Phone Numbers, Purchases/Cancellation/Refunds, Additional Purchases & Payments, 3DS Agreement, Wallet Transfers, Referral Program, Delivery, Warranties Disclaimer, Severability Clause, Contact Us.

---

## 10. Features — `/features` — Phase 2 *(MVP: folded into Home's feature-highlights section)*

| Section | Content |
|---|---|
| Header | Overview headline |
| Feature deep-dives | One block per capability with a short illustration: Rent-a-number flow, Short vs Long-term rentals, Wallet & Payments, Public API & Webhooks, Security & account controls, Referral program (marked "coming soon" until Phase 2 ships) |
| CTA | Sign-up banner |

## 11. API / Developers — `/api` — Phase 2 *(MVP: a stub linking to Swagger-generated docs once the backend ships them)*

| Section | Content |
|---|---|
| Intro | sms-activate-compatible positioning, link to get an API key from `/profile` |
| Endpoint reference | Table: getBalance, getNumber, getStatus, setStatus, getPrices, transfer, webhooks |
| Code examples | curl snippets per endpoint |
| Webhook docs | Payload shape, retry behavior |
| Rate limits | Concurrency limit note |

## 12. FAQ — `/faq` — Phase 2

Categorized accordion: Billing & Payments, Account & Security, Using the API, Refunds & Support.

## 13. About Us — `/about` — Phase 2

Mission/vision (reuses `REQUIREMENTS.md`'s framing), short story, contact CTA.

## 14. Referral Program (marketing) — `/referral` — Phase 2

Public-facing explainer of the referral program (separate from the logged-in `/referrals` dashboard page) — commission %, cap, attribution window, "Sign up to get your link" CTA. Ships alongside the referral feature itself.

## 15. Status — `/status` — Phase 2

Public uptime/provider-health page — a trust-building feature once the platform has real uptime history to show; not meaningful on day one.

## 16. 404 Not Found — `not-found.tsx` — **MVP**

Standard Next.js `not-found.tsx` at the `(public)` root — simple "page not found" + link back home.

---

## Route inventory (matches `apps/frontend/src/app/(public)/`)

```
(public)/
├── page.tsx                 /              MVP
├── pricing/page.tsx         /pricing       MVP
├── login/page.tsx           /login         MVP
├── signup/page.tsx          /signup        MVP
├── forgot-password/page.tsx /forgot-password  MVP
├── reset-password/page.tsx  /reset-password   MVP
├── contact/page.tsx         /contact       MVP
├── privacy-policy/page.tsx  /privacy-policy MVP
├── terms/page.tsx           /terms         MVP
├── features/page.tsx        /features      Phase 2
├── api/page.tsx             /api           Phase 2
├── faq/page.tsx             /faq           Phase 2
├── about/page.tsx           /about         Phase 2
├── referral/page.tsx        /referral      Phase 2
├── status/page.tsx          /status        Phase 2
└── not-found.tsx            (404)          MVP
```
