# Frontend Architecture

`apps/frontend` — a single Next.js 16 App Router application (not three separate apps), split internally by route group.

## Routing

```
apps/frontend/src/app/
├── (public)/   → /, /pricing, /login, /signup, /blog, ...   — no auth required
├── (client)/   → /dashboard, /wallet, /history, /stats,      — any logged-in user
│                 /referrals, /profile
├── (admin)/    → /admin, /admin/services, /admin/users, ...  — role === admin/staff
└── api/        → Route Handlers — this app's own /api/* proxy layer
```

Route-group folders `(public)`, `(client)`, `(admin)` do not appear in the URL and enforce nothing by themselves — they exist to give each area its own `layout.tsx`. **The actual access-control boundary is `src/proxy.ts`**, Next.js middleware that:
1. Reads the `odosms_token` httpOnly cookie.
2. Verifies it with `jose` (edge-compatible) against the same `JWT_SECRET` the backend signs with.
3. Redirects to `/login` (with a `?redirect=` back-link) if there's no valid session on a `(client)`/`(admin)` route.
4. Redirects a non-admin/staff session away from `/admin/*`, and an admin/staff session away from the `(client)` area, to keep each role in its own space.

This check is edge-only (no database round-trip) — it is a UX convenience, not the real security boundary. The backend re-verifies every request independently against the live database.

## Server + Client Component Pattern

The established convention throughout the app: a **server** `page.tsx` does an authenticated `backendFetch()` (attaching the session cookie as a Bearer token server-side) for the initial data, then passes it as props into a `'use client'` leaf component that self-manages subsequent interaction (pagination, search, mutations). This keeps the initial page load server-rendered while avoiding a full client-side data-fetching waterfall for it.

## API Client Layer

The frontend never calls the NestJS backend directly from browser code for authenticated data. Instead:
- `apps/frontend/src/app/api/**/route.ts` — this app's own Route Handlers, which read the httpOnly cookie server-side and forward to the backend (`backendFetch()`/`proxyToBackend()` in `src/lib/serverApi.ts`).
- Client components call this app's own `/api/*` routes with `fetch()`, never the backend's `NEXT_PUBLIC_API_URL` directly for anything requiring auth — the raw JWT is never exposed to client-side JavaScript.
- A small number of genuinely public, unauthenticated reads (e.g. the pricing page's live service list) fetch `NEXT_PUBLIC_API_URL` directly from the browser.

## State Management

`zustand` (`src/stores/`), two stores:
- `walletStore` — balance + transactions, with a shared polling interval (`useWalletPolling()`) so multiple components (TopBar, dashboard stats, wallet page) share one network request instead of each polling independently.
- `rentalsStore` — the active-rentals list, same shared-polling pattern.

## Authentication Handling (Client Side)

- `useCurrentRole()` hook — fetches `/api/me`, returns `'user' | 'staff' | 'admin' | null` (`null` = unknown/loading, deliberately treated as "show everything" to avoid a flash of hidden controls).
- `RoleGuard` component — renders children optimistically, only swaps to a loading state + redirect if a role mismatch is detected client-side after the fact (the middleware already caught the common case before the page even rendered).

## Forms &amp; Validation

Plain controlled React forms with inline `useState`; server-side validation (`class-validator` on the backend DTOs) is the actual source of truth — the frontend does not duplicate a separate validation schema library.

## UI System

Tailwind CSS (v4 syntax), no separate component library. Shared primitives live directly in `src/components/`: `Modal.tsx`, `TablePagination.tsx`, `StatCard.tsx`, `ToggleSwitch.tsx`, `Avatar.tsx`, `icons.tsx` (hand-authored SVG icon set), plus area-specific folders (`components/admin/`, `components/dashboard/`, `components/marketing/`).

## Design System Conventions (established, not enforced by tooling)

- Admin tables: search box (left) + Add button (right, create-capable resources) + sticky-header scrollable body + bottom pagination with a page-size selector.
- Sidebar active-item highlight: `bg-slate-800` (a muted dark tone against the `bg-slate-950` sidebar background), not a bright accent color.
- Icon buttons over text-link actions in table action columns, with `title`/`aria-label` for accessibility.

## Rendering Strategy

Server-Side Rendering (SSR) for the initial load of every authenticated page (via the server `page.tsx` + `backendFetch()` pattern above); no Static Site Generation (SSG) is used for authenticated content. Public marketing pages are also server-rendered per-request (`cache: 'no-store'` on their data fetches) rather than statically generated at build time — **confirms live pricing/content, at the cost of not using Next.js's static optimization**.

## Performance Notes

- Route-based code splitting is inherent to the Next.js App Router — the admin bundle is not shipped to a public-site visitor.
- No explicit image-optimization strategy beyond Next.js defaults was found in the admin/blog cover-image flow (**Requires confirmation** whether `next/image` vs. plain `<img>` is used consistently — cover images were implemented as plain `<img>` tags in the blog feature).
