# User Roles

DiceSMS defines three roles in `Role` (Prisma enum: `user`, `staff`, `admin`) plus an implicit unauthenticated "Guest" state. There is no "Super Admin", "Manager", "Vendor", or "Moderator" role in the codebase — inventing them here would misrepresent the system.

## Guest (unauthenticated)

- Can browse the public marketing site, pricing, blog, FAQ, legal pages.
- Can sign up or log in.
- Cannot access `/dashboard`, `/wallet`, `/admin`, or any authenticated API route (redirected to `/login` by `apps/frontend/src/proxy.ts`; rejected `401` by the backend regardless of the frontend redirect).

## User (`role: user`)

- The default role on signup.
- Accesses `/dashboard`, `/wallet`, `/history`, `/stats`, `/referrals`, `/profile`.
- Can rent numbers, manage their own wallet, view their own history/stats, manage their own referral link, and manage their own profile/2FA/API key.
- Cannot access anything under `/admin/*` — the frontend middleware redirects a `user` role away from `/admin/*` back to `/dashboard`, and the backend independently rejects it.

## Staff (`role: staff`)

- A read-only admin-console role, layered on top of `user`.
- Can view `/admin` (Overview), `/admin/users`, `/admin/payments`, `/admin/referrals`, `/admin/audit-log` — enforced by the `StaffOrAdmin()` guard on those specific read endpoints.
- **Cannot mutate anything** — every write endpoint (`POST`/`PATCH`/`PUT`/`DELETE` under `/admin/*`) is `AdminOnly()`, which staff does not satisfy.
- The admin sidebar UI itself hides mutating controls for a staff session (a UX convenience — the backend guard is the actual security boundary).

## Admin (`role: admin`)

- Full control: every `/admin/*` module — services/pricing, users (including ban, balance adjustment, role grants), providers, payments (including manual refunds), CMS, settings, referral oversight, audit log.
- Also has an env-var-based break-glass path: any email listed in `ADMIN_EMAILS` is treated as `admin` even if its `User.role` column says otherwise — a safety net so a bad database state or an accidentally-revoked role can never fully lock the deployment operator out. `role: staff` has no such fallback.

## Role Resolution

A user's effective role is computed at login/session-refresh time (`AuthService.roleOf`):

```
if User.role === 'admin' → admin
else if User.role === 'staff' → staff
else if User.email ∈ ADMIN_EMAILS (env var) → admin
else → user
```

Role is carried in the JWT payload and re-verified against the database on every guarded backend request (`JwtStrategy` looks up the live `User.role`/`tokenVersion`/`isBanned`, not just what the token claims) — so a role change or a ban takes effect on the very next request, not just the next login.

See [`permissions.md`](permissions.md) for the full module-by-module permission matrix.
