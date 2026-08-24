# 22 — Performance & Scalability Documentation

## 22.1 Current Performance Characteristics (Verified)

| Aspect | Current behavior |
|---|---|
| Rental status polling | Server-side, ~3-second interval per active `WAITING` rental (`RentalPollingProcessor`, `POLL_INTERVAL_MS = 3000`), implemented as a self-re-enqueuing BullMQ job (not a fixed cron over all rentals at once). |
| Database access pattern | Direct Prisma queries per request; no caching layer is implemented anywhere in the backend. |
| List endpoint result sizes | Fixed caps, no pagination (`GET /rentals` → 50, `GET /wallet` transactions → 20, `GET /admin/users` → 200, `GET /admin/payments` → 200). See `09-api-documentation.md` "Global Behaviors". |

## 22.2 Caching

**Not implemented.** No Redis-backed response cache, no in-memory cache, no HTTP cache headers are set on any API response. Redis is currently used exclusively for the BullMQ job queue, not as a cache. **Clarification Required (C-13)**: confirm whether the public `GET /services` endpoint (read-heavy, changes infrequently) should be cached, and to what TTL, once real traffic volume exists.

## 22.3 Database Indexing

Two explicit indexes exist in the schema (`07-database-design.md`):
- `rentals(userId, status)` — supports the concurrency-limit count query and per-user rental listing.
- `transactions(userId, createdAt)` — supports the wallet history query.

No other explicit indexes are defined beyond the implicit ones Prisma/PostgreSQL create for primary keys and `@unique` fields (e.g. `users.email`, `services.code`).

## 22.4 Pagination

**Not implemented on any endpoint** — see `09-api-documentation.md` "Global Behaviors" (Clarification C-09). This is the most significant near-term scalability gap: once user count or transaction volume grows meaningfully past the current fixed-window sizes, the admin list endpoints in particular (`GET /admin/users`, `GET /admin/payments`, currently capped at 200 rows) will silently truncate rather than paginate.

## 22.5 Asynchronous Processing / Queueing

Implemented via BullMQ (rental-status polling, delayed retry pattern) and RabbitMQ (domain event publishing for `sms.received`). Both are architecturally justified as separate tools for separate problems (see `06-system-architecture.md` §6.4) rather than overlapping responsibilities.

## 22.6 API Optimization

- Response shapes are hand-mapped DTOs, not raw Prisma entities, keeping payloads minimal (e.g. `RentalsService.toDto`).
- No N+1 query issues are apparent in the current service methods — list queries use `include` for their one level of needed relations (e.g. `rental.findMany({ include: { service: true, smsCodes: true } })`) rather than looping per-row queries.

## 22.7 Frontend Optimization

- The frontend uses Next.js Server Components for most read paths (server-side data fetch, no client-side loading spinner needed for initial render) and Route Handlers as a same-origin BFF layer for authenticated mutations (`apps/frontend/src/lib/serverApi.ts`).
- The dashboard's live rental table polls its own `/api/rentals` route every 3 seconds client-side (`DashboardClient.tsx`), matching the backend's own polling cadence — this is a simple, working approach for current expected concurrency, not yet optimized (e.g. no WebSocket/SSE push exists to eliminate client-side polling).

## 22.8 Scalability Position (Honest Assessment)

The backend is a single deployable ("modular monolith," §6.3) — this is an intentional, documented choice matched to current team size and traffic (ADR-002's reasoning applied to the backend as well). No horizontal-scaling configuration (multiple backend replicas behind a load balancer, Redis/RabbitMQ clustering) has been set up or tested. **Clarification Required (C-14)**: no approved target for concurrent users, rentals/minute, or transaction volume exists yet (NFR-009 in `02-requirement-specification-srs.md`) — without one, it is not possible to state with confidence at what point the current architecture would need to scale out.

## 22.9 Recommendations (do not alter current implementation)

- **Recommendation**: add pagination to the four list endpoints identified in §22.4 before real production data volume accumulates, to avoid a silent-truncation failure mode.
- **Recommendation**: once a caching requirement is confirmed (§22.2), Redis is already present in the stack and is the natural choice — no new infrastructure component would be needed.
- **Recommendation**: if live-polling load becomes a measured problem, consider WebSocket or Server-Sent Events for rental status push to the dashboard, replacing client-side polling — this is a frontend-only change, no backend contract change required, since the backend already computes state changes it currently just doesn't push.
