# odoSMS — Architecture Decision Records (ADR)

Short, dated records of decisions that shaped this repo's structure — written so a new engineer (or future us) can see *why*, not just *what*.

---

## ADR-001 — Backend wholesale SMS provider: SMS-Man primary, 5sim secondary, GrizzlySMS niche fallback

**Date:** 2026-08-19
**Status:** Accepted

**Context:** The original plan assumed SMS-Activate.org as the primary backend supplier. Research showed SMS-Activate itself shut down in December 2025, and its marketed "successor" Hero-SMS carries credible exit-scam allegations (35/100 trust score, blacklisted by security vendors, migrated users' balances never honored).

**Decision:** Source numbers from **SMS-Man** (primary — best independent reliability rating, largest catalog), **5sim.net** (secondary/failover — cheapest, decent API), and **GrizzlySMS** (niche fallback — only for Telegram/Discord-class services where it tests well). **Hero-SMS is explicitly excluded.**

**Consequence:** The `ProviderAdapter` interface (see `apps/backend/src/provider`) must never be written as if one provider is permanent — a second, tested, production-ready adapter is mandatory before launch, not a "someday" item. See ADR-003 for the resulting architecture rule.

---

## ADR-002 — Single frontend app, role-based access — not three separate deployable apps

**Date:** 2026-08-24
**Status:** Accepted (supersedes an earlier draft of this repo that split `client-dashboard`, `admin-dashboard`, and `website` into three separate Next.js apps)

**Context:** An earlier pass at this repo scaffolded three independent Next.js apps — one for the client dashboard, one for the admin dashboard, one for the public website — reasoning that separating the admin bundle from public-facing code is good security hygiene, and that each area could deploy/scale independently. The team decided against this: **there will be one dashboard, one frontend project.** Branches are still organized per area of work (client dashboard / admin dashboard / website), but they all land in the same app.

**Decision:** `apps/frontend` is the **only** Next.js app. It is split internally by **Next.js route groups**, not by separate deployables:

```
apps/frontend/src/app/
├── (public)/    → /, /pricing, /login, /signup           — no auth required
├── (client)/    → /dashboard, /wallet, /history,          — any logged-in user
│                  /referrals, /profile
└── (admin)/     → /admin, /admin/services, /admin/users   — role === 'admin' only
```

Access control is enforced in one place, `apps/frontend/src/proxy.ts`, which:
1. Reads the `odosms_token` httpOnly cookie set by the backend on login.
2. Verifies it with `jose` (edge-compatible JWT verification) against the same `JWT_SECRET` the NestJS backend signs with.
3. Redirects to `/login` if there's no valid session on a `(client)` or `(admin)` route.
4. Redirects non-admins away from `/admin/*` back to `/dashboard`.

Route-group folders `(public)`, `(client)`, `(admin)` do **not** appear in the URL and enforce nothing by themselves — they exist purely to give each area its own `layout.tsx` and to keep the branch-to-folder mapping in `docs/GIT_WORKFLOW.md` exact. The actual security boundary is the middleware, not the folder name.

**Why this over three apps:**
- One Next.js build, one deploy, one Docker service (`frontend`, port 3001) instead of three — meaningfully less operational overhead for a small team on a 2-week MVP timeline.
- Shared UI primitives (buttons, tables, the design system) live in one place with no cross-app package to version and publish.
- The team explicitly chose "one dashboard" as a product decision, not just a technical shortcut.

**Trade-off accepted:** admin code technically ships in the same JS build as the public site (though route-based code-splitting keeps admin-only chunks out of the public bundle at request time, since Next.js only loads the JS for the route actually visited). If a hard security boundary between admin and everything else becomes a real requirement later (e.g. a compliance audit demands it), revisit this ADR and split `(admin)` back out into `apps/admin` — the route-group structure makes that split mechanical rather than a rewrite, since the pages/layouts already live in an isolated subtree.

**Branch mapping stays area-based, not app-based** (see `docs/GIT_WORKFLOW.md` §2): `client-dashboard/<name>`, `admin-dashboard/<name>`, and `website/<name>` branches all target `apps/frontend`, just different route-group subtrees, so parallel work stays low-conflict without needing separate repos or apps.

---

## ADR-003 — Provider abstraction is a hard architectural requirement, not an optimization

**Date:** 2026-08-19
**Status:** Accepted

**Context:** Directly downstream of ADR-001 — this market has now seen two major backend providers (SMS-Activate, and the platform DaisySMS built on top of it) disappear within months of each other.

**Decision:** `apps/backend/src/provider` defines a single `ProviderAdapter` interface (`getNumber`, `getStatus`, `cancel`, `getPrices`) implemented separately per supplier (`SmsManAdapter`, `FiveSimAdapter`, `GrizzlySmsAdapter`). A `ProviderRouterService` selects and fails over between them at runtime. This ships in the initial backend build (see `PROJECT_PLAN.md` Phase 1/2), not as a later hardening pass — a single-provider MVP that only gets abstraction "later" is treated as a launch-blocking gap, because the entire premise of entering this market is that the previous incumbents didn't have it.

**Consequence:** Every new provider integration is a new adapter class behind the existing interface — never a special case threaded through the rental/wallet business logic.

---

## ADR-004 — Provider capability flags (`supportsLongTerm`) instead of per-provider special-casing

**Date:** 2026-09-22
**Status:** Accepted

**Context:** The Durian RCS adapter (`apps/backend/src/provider/adapters/durianrcs.adapter.ts`) sources numbers that Durian's own API releases automatically 5 minutes after issuance — it can fulfill a one-time rental but can never stay assigned to one customer across days the way a long-term rental (`Rental.isLtr`) needs. Before this change, nothing in `ProviderAdapter` or `RentalsService.reserveNumber()` distinguished "this provider can do LTR" from "this provider can rent a number at all" — an LTR request could route to Durian RCS and silently fail to actually hold the number for the billing period.

**Decision:** `ProviderAdapter` (`apps/backend/src/provider/interfaces/provider-adapter.interface.ts`) gained an optional `supportsLongTerm?: boolean` capability flag, defaulting to `true` when unset so every adapter written before this flag existed (Tell A Bot, Getatext, SMS-Man, mock) keeps behaving exactly as before. `RentalsService.reserveNumber()` now skips a candidate provider when `dto.isLtr && candidate.adapter.supportsLongTerm === false`. `DurianRcsAdapter` sets `supportsLongTerm = false`. Its `getCountryList()` was also narrowed to US only (`cuy === 'us'`), rather than the 100+ countries Durian's real `getCountryPhoneNum` response reports — the catalog imported from Durian's dashboard was priced per service with no per-country breakdown, so exposing other countries would let a customer pick one the imported price was never actually quoted for. Separately, the adapter's base API path, its SMS waiting-vs-terminal status code handling, and its `getMobile`/`getCountryList` request parameters were corrected to match Durian's real v2.0 API (previously had bugs causing failed/incorrect calls).

**Consequence:** An optional capability flag on `ProviderAdapter`, defaulting to the pre-existing behavior and checked by the router/service layer, is the template for any future provider-specific constraint — consistent with ADR-003's rule that a new provider is a new adapter behind the existing interface, never a special case threaded through business logic.
