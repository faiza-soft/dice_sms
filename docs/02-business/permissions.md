# Permission Matrix

Verified directly against each controller's guards (`@AdminOnly()` / `@StaffOrAdmin()` at the class level, with a handful of endpoints re-restricted to admin-only at the method level via `@Roles('admin')` even inside an otherwise staff-readable controller).

## Client-Facing Modules

| Module | Guest | User | Staff | Admin |
|---|:---:|:---:|:---:|:---:|
| Browse public site / pricing / blog | ✓ | ✓ | ✓ | ✓ |
| Sign up / log in | ✓ | — | — | — |
| Rent a number | ✗ | ✓ | ✓ (as a user) | ✓ (as a user) |
| Manage own wallet (deposit/transfer) | ✗ | ✓ | ✓ | ✓ |
| Manage own referral link | ✗ | ✓ | ✓ | ✓ |
| Manage own profile / 2FA / API key | ✗ | ✓ | ✓ | ✓ |

## Admin Console Modules

| Module | Endpoint(s) | Staff | Admin |
|---|---|:---:|:---:|
| Overview | `GET /admin/overview` | ✓ view | ✓ view |
| Users — view | `GET /admin/users`, `/export` | ✓ view | ✓ view |
| Users — ban/adjust/role-grant | `PATCH /admin/users/:id` | ✗ | ✓ mutate |
| Payments — view | `GET /admin/payments`, `/export` | ✓ view | ✓ view |
| Payments — refund | `POST /admin/payments/rentals/:id/refund` | ✗ | ✓ mutate |
| Referrals — view | `GET /admin/referrals` | ✓ view | ✓ view |
| Audit log — view | `GET /admin/audit-log` | ✓ view | ✓ view |
| Services &amp; pricing | `admin/services/*` | ✗ | ✓ full |
| Providers | `admin/providers/*` | ✗ | ✓ full |
| Service suggestions | `admin/suggestions/*` | ✗ | ✓ full |
| Blog CMS | `admin/blog/*` | ✗ | ✓ full |
| FAQ / Features / Pages CMS | `admin/cms/*` | ✗ | ✓ full |
| Announcement banner | `admin/cms/banner` | ✗ | ✓ full |
| Settings (site + admin management) | `admin/settings/*` | ✗ | ✓ full |

**Legend:** "view" = read-only (`GET`); "mutate" = create/update/delete; "full" = every CRUD operation on the module, all admin-only.

## Guard Implementation Notes

- `AdminOnly()` = `JwtAuthGuard` + `RolesGuard` + `@Roles('admin')` — every write-capable admin module.
- `StaffOrAdmin()` = same guards, `@Roles('staff', 'admin')` — applied at the controller class level on Users/Payments/Referrals/Audit-Log/Overview so staff can view them.
- Where a controller is class-level `StaffOrAdmin()` but contains a genuinely dangerous mutation (`AdminUsersController.adjust`, `AdminPaymentsController.refundRental`), that single method carries its own `@Roles('admin')`, which overrides the class-level roles for that method only (`RolesGuard` uses NestJS's `getAllAndOverride`, so the closer-scoped decorator wins). This means the same controller can safely expose read access to staff while keeping its one mutating action admin-only.
- Every guard re-checks the **live** database row (`JwtStrategy.validate`) — a role change, ban, or `tokenVersion` bump (logout) takes effect on the very next request, not on next login.
- The legacy API (`/stubs/handler_api.php`) uses a completely separate guard (`ApiKeyGuard`) — it is not part of this role system at all; it authenticates by `api_key` and only ever acts as the calling user (never staff/admin-scoped).
