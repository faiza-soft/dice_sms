# Frontend State Management

## Server State (Initial Load)

No client-side data-fetching library (no React Query/SWR) is used for the initial page load. Every server `page.tsx` under `(client)`/`(admin)` calls `backendFetch()` (server-side, attaches the session cookie as a Bearer token) and passes the result as props into a client component — see [`../03-architecture/frontend-architecture.md`](../03-architecture/frontend-architecture.md).

## Shared Client State — Zustand

Two stores under `src/stores/`:

### `walletStore`
```ts
{ balanceCents: number | null, transactions: Transaction[], hydrate(), refresh() }
```
`hydrate()` seeds the store from server-fetched `initialWallet` props (once, on mount, via `useEffect`); `refresh()` re-polls `/api/wallet`. `useWalletPolling()` is a hook every component that needs live wallet data calls — it increments a shared subscriber count and starts exactly one `setInterval` (10s) for the whole app, torn down when the last subscriber unmounts. Before this pattern existed, TopBar/dashboard-stats/recent-activity each ran an independent poll.

### `rentalsStore`
Same shape/pattern, 3-second poll interval (matching the backend's own rental-status polling cadence), used by the active-rentals table, the sidebar's active-rentals badge, and the dashboard/stats pages.

## Local Component State

Everything else — form inputs, modal open/closed, table search/pagination state, admin CRUD form fields — is plain `useState`/`useEffect` inside the owning client component. No global state library is used for this; each `Admin*Client.tsx` and `*Client.tsx` component owns its own local UI state independently.

## Client-Side Auth State

`useCurrentRole()` (`src/hooks/useCurrentRole.ts`) fetches `/api/me` once and returns the role; `null` is treated as "unknown, not yet loaded" rather than "logged out", specifically to avoid a flash of hidden admin controls while the fetch is in flight for the common admin-session case.

## Cross-Tab / Persistence

**Not implemented.** No `localStorage`/`sessionStorage` persistence of application state was found — every store re-hydrates from the server on each fresh page load. Session identity itself persists via the httpOnly cookie (browser-managed, not JS-readable), not via any client-side store.
