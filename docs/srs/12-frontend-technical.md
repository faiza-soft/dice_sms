# 12 — Frontend Technical Documentation

## 12.1 Stack

| Layer | Choice | Version (from `apps/frontend/package.json`) |
|---|---|---|
| Framework | Next.js (App Router) | see `package.json` — Next.js 16 generation (uses the `proxy.ts` convention, not `middleware.ts`) |
| Language | TypeScript | `^5.x` |
| UI library | React | latest per `package.json` |
| Styling | Tailwind CSS (via `@tailwindcss/postcss`) | — |
| Edge JWT verification | `jose` | used in `proxy.ts` only (edge-runtime compatible; the backend's own JWT verification uses `@nestjs/jwt`/Passport, not `jose`) |
| Linting | ESLint + `eslint-config-next` | — |

No component library (MUI, Chakra, shadcn, etc.) and no client-side state-management library (Redux, Zustand, etc.) are installed — state is handled with React's built-in hooks plus server-fetched initial data, consistent with `11-ui-ux-screens.md` §11.3's note that there is no separate design-system dependency.

## 12.2 Application Structure — Single App, Route Groups (ADR-002)

```
apps/frontend/src/
  app/
    (public)/    — no-auth marketing + auth entry pages
    (client)/    — authenticated user dashboard pages
    (admin)/     — authenticated admin-only pages
    api/         — Route Handlers (same-origin BFF layer)
  components/
    admin/       — admin-screen Client Components (e.g. AdminUsersClient)
  lib/
    serverApi.ts — backend-fetch helper, forwards the session cookie as Authorization: Bearer
  proxy.ts        — edge middleware-equivalent, route-group access gating
```

This is **one Next.js application**, not three separate apps — a deliberate architectural decision (ADR-002 in `06-system-architecture.md`) driven by shared auth state, shared design system, and avoiding duplicated build/deploy pipelines for what is functionally one product with three audiences.

## 12.3 Data-Fetching Pattern

Every page follows the same two-part pattern (confirmed across `admin/users`, `admin/payments`, `client/history`, etc.):

1. **Server Component** (the `page.tsx` file itself) calls `backendFetch()` from `lib/serverApi.ts` to fetch initial data server-side, using the request's session cookie forwarded as a Bearer token — this means the very first render already has real data, no client-side loading spinner is needed for the initial view.
2. That initial data is passed as a prop into a **Client Component** (e.g. `AdminUsersClient`) which owns all interactive behavior — forms, buttons, polling, optimistic UI — for that screen.

Route Handlers under `app/api/**` exist specifically for flows that must originate from the browser itself (e.g. setting the httpOnly auth cookie on login/signup — a Server Component cannot set a response cookie the way a Route Handler can) — see `10-authentication-authorization.md` §10.3.

## 12.4 Authentication State on the Frontend

- The JWT lives only in an httpOnly cookie (`odosms_token`) — never in `localStorage`/`sessionStorage`, and never readable by client-side JavaScript (§10.3).
- `proxy.ts` performs the route-group gating check at the edge using `jose` (chosen specifically because it works in the Edge Runtime, unlike `@nestjs/jwt`'s Node-only dependencies) — this is a UX convenience, not the security boundary (§10.4).
- Client Components that need to know "am I an admin" for conditional UI rendering receive that from the server-fetched initial props (from `/auth/me`, API-003), not by decoding the cookie client-side.

## 12.5 Real-Time / Polling Behavior

The dashboard and any other "live" screen uses `setInterval`-driven `fetch` calls against the frontend's own `/api/*` Route Handlers (not directly against the backend from the browser) — see `29-client-dashboard.md` §29.1 and `22-performance-scalability.md` §22.7 for the specific 3-second cadence and the noted absence of WebSocket/SSE push.

## 12.6 Build & Run

- Dev: `next dev` inside the `frontend` Docker service, hot-reloading.
- Production build: `next build` (standard Next.js output) — see `17-deployment.md` for the container build step.

## 12.7 Known Gaps

- No automated frontend test suite exists (no Jest/React Testing Library/Playwright setup in `apps/frontend`) — see `15-testing.md` for the full testing-coverage inventory and priority ordering.
- No shared error-display component (`25-error-handling.md` §25.3, C-22).
- No formal accessibility audit performed (`11-ui-ux-screens.md` §11.5, C-20).
