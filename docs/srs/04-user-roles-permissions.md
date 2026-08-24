# 04 — User Roles & Permission Documentation

## 4.1 Role Definitions

| ID | Role | Definition |
|---|---|---|
| ROLE-001 | GUEST | An unauthenticated visitor. No session. |
| ROLE-002 | USER | An authenticated account with `role = user` (the default). Holds a session (JWT). |
| ROLE-003 | ADMIN | An authenticated account whose email is listed in `ADMIN_EMAILS`, granted `role = admin` at login (BR-060). |
| ROLE-004 | API-USER | Any holder of a valid per-account API key, authenticated via `ApiKeyGuard` against the legacy endpoint only. Not a distinct account type — any USER or ADMIN account can also act as an API-USER once it has generated a key. |

odoSMS has exactly two authorization mechanisms, and they are deliberately non-interchangeable (BR — see `10-authentication-authorization.md`):
- **Session-based** (JWT, httpOnly cookie) — for the dashboard/REST API. Guarded by `JwtAuthGuard`, with `RolesGuard` + `@Roles('admin')` for admin-only routes.
- **API-key-based** — for the legacy automation endpoint only. Guarded by `ApiKeyGuard`. A JWT never authorizes a legacy-API call, and an API key never authorizes a JWT-guarded route.

## 4.2 Permission Matrix

Legend: **F** = Full access, **O** = Own records only, **R** = Read-only, **—** = No access.

| Capability | GUEST | USER | ADMIN | API-USER |
|---|---|---|---|---|
| View public website (home, pricing, legal pages) | F | F | F | — |
| Register a new account | F | — | — | — |
| Log in / receive session | F | — | — | — |
| View own profile | — | O | O | — |
| Generate/regenerate own API key | — | O | O | — |
| View service catalog (active, priced) | R | R | R | R |
| Rent a phone number | — | O | O | O |
| View own rentals | — | O | O | O |
| Cancel own rental (while WAITING) | — | O | O | O |
| View own wallet balance & transactions | — | O | O | — |
| Deposit funds | — | O | O | — |
| Transfer funds to another user | — | O (if `transfersEnabled`) | O | — |
| Create/update a service (pricing, provider mapping) | — | — | F | — |
| List all users | — | — | F | — |
| Adjust any user's balance / ban status / rental limit | — | — | F | — |
| List/toggle provider accounts | — | — | F | — |
| View all users' transactions (reconciliation) | — | — | F | — |
| View admin overview stats | — | — | F | — |
| Access `/admin/*` routes (frontend) | — | — | F | — |

## 4.3 Restricted Actions (explicitly denied, verified in code)

| ID | Restriction | Enforcement point |
|---|---|---|
| RES-001 | A USER cannot access any `/admin/*` backend route, regardless of frontend state. | `RolesGuard` + `@Roles('admin')` on every Admin* controller (server-side; not bypassable via direct API calls). |
| RES-002 | A USER cannot access another user's rentals, wallet, or profile data — every query is scoped by the authenticated user's own ID (`user.sub` from the JWT), never a client-supplied user ID. | `RentalsController`, `WalletController` (all methods take `@CurrentUser()`, never accept a target user ID from the request). |
| RES-003 | A banned user cannot obtain a new session. | `AuthService.login` checks `isBanned` before issuing a JWT. |
| RES-004 | A user cannot transfer funds unless they have explicitly enabled transfers on their own account. | `WalletService.transfer` — `transfersEnabled` defaults to `false`. |
| RES-005 | A user cannot rent past their assigned concurrency limit, even via the legacy API. | `RentalsService.create` (shared by both API surfaces per BR-061 in `03-business-logic.md`). |
| RES-006 | An API key cannot be used to reach any JWT-guarded route (dashboard/REST API), and a JWT cannot be used to reach the legacy API. | Two distinct guards (`JwtAuthGuard` vs `ApiKeyGuard`), never combined on the same route. |

## 4.4 Frontend Route Access (role-based route groups, ADR-002)

| Route group | Path examples | Access rule | Enforced by |
|---|---|---|---|
| `(public)` | `/`, `/pricing`, `/login`, `/signup` | No session required | No guard needed |
| `(client)` | `/dashboard`, `/wallet`, `/history`, `/profile` | Valid session required (any role) | `apps/frontend/src/proxy.ts` (UX layer) + backend `JwtAuthGuard` (real boundary) |
| `(admin)` | `/admin`, `/admin/services`, `/admin/users`, ... | Valid session **and** `role === 'admin'` | `proxy.ts` (UX layer) + backend `RolesGuard`/`AdminOnly()` (real boundary) |

**Important**: the frontend's `proxy.ts` redirect is a UX convenience only — it prevents a page from rendering before a redirect, but it is not the security boundary. The backend re-validates the JWT and role on every single protected API call, independent of what the frontend did or didn't check. This is by design (see ADR-002, `SECURITY_REQUIREMENTS.md` §3).

## 4.5 Role Assignment / Change Process

**Current process (MVP)**: Admin role is granted purely by the `ADMIN_EMAILS` environment variable. To promote a user to admin: add their email to `ADMIN_EMAILS` and have them log in again (or hit `/auth/refresh`) to receive a session reflecting the new role. There is no in-app "make this user an admin" action yet.

**Clarification Required (C-05)**: A real admin-management UI (`/admin/settings` → "Admin team" section) is planned per `docs/DASHBOARD_PLAN.md` §B9 but not implemented. Confirm whether this is required before the current release is considered feature-complete, or remains an approved Phase 2 item.

## 4.6 Super Admin / Staff / Other Roles

No `Super Admin`, `Staff`, or other intermediate role exists in the current system — only USER and ADMIN. **Clarification Required (C-06)**: if a future requirement needs a role with partial admin privileges (e.g. support staff who can view but not adjust balances), this must be defined as a new approved requirement before implementation; it is not assumed here.
