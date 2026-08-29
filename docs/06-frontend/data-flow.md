# Frontend Data Flow

## Authenticated Read (Initial Page Load)

```
Browser requests /wallet
  → proxy.ts verifies the odosms_token cookie (edge, signature-only)
  → page.tsx (Server Component) runs
  → backendFetch('/wallet') — attaches the cookie's token as a Bearer header, server-side
  → NestJS backend re-verifies the JWT for real (JwtStrategy, live DB check)
  → JSON returned, becomes initialWallet
  → <WalletClient initialWallet={...} /> renders, fully hydrated on first paint
```

## Authenticated Read (Subsequent Client Interaction — e.g. changing a table's page/search)

```
User types in the search box / clicks a page number
  → client component calls fetch('/api/wallet/transactions?...')
  → this app's own Route Handler (apps/frontend/src/app/api/wallet/transactions/route.ts)
  → proxyToBackend() — reads the httpOnly cookie server-side again, forwards to the backend
  → backend responds, Route Handler passes it straight through
  → client component updates local state
```
The raw JWT never reaches client-side JavaScript at any point in this flow — every browser-initiated request goes to this app's own `/api/*` routes, never directly to the NestJS backend with a token attached in JS.

## Public (Unauthenticated) Data

Two patterns coexist:
- Server-rendered pages (e.g. `/pricing`, `/blog`) fetch the backend directly from the server component, no cookie needed.
- A small number of client components fetch `NEXT_PUBLIC_API_URL` directly from the browser for genuinely public data (e.g. a live service list on a form) — this is a different base URL (public-facing) from `CORE_API_URL` (Docker-internal, server-only), by design.

## Write / Mutation Flow

```
Form submit (e.g. Rent Number)
  → fetch('/api/rentals', { method: 'POST', body })
  → Route Handler forwards to the backend with the session Bearer token
  → backend validates (DTO + guards) → Service → Prisma → response
  → on success, the relevant zustand store's refresh() is called
    (so every component sharing that store updates, not just the one that submitted)
```

## CSRF Defense

Every non-`GET`/`HEAD`/`OPTIONS` request to this app's own `/api/*` routes is checked by `proxy.ts` against the request's `Origin`/`Referer` header before it's even allowed to reach the Route Handler — a request without a matching same-origin header is rejected `403` regardless of cookie validity. This exists because the httpOnly session cookie alone (`sameSite: lax`) is not a complete CSRF defense on its own for state-changing POST/PATCH/DELETE requests.

## Diagram

```mermaid
sequenceDiagram
    participant B as Browser
    participant FE as Next.js Route Handler
    participant BE as NestJS Backend
    B->>FE: fetch('/api/wallet') (cookie sent automatically)
    FE->>FE: read httpOnly cookie server-side
    FE->>BE: GET /wallet, Authorization: Bearer <token>
    BE->>BE: JwtAuthGuard verifies against live DB
    BE-->>FE: JSON
    FE-->>B: JSON (cookie/token never exposed to browser JS)
```
