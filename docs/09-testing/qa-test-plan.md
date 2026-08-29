# QA Test Plan

A manual test matrix for the features that actually exist. Items marked ✅ have automated coverage (see [`testing.md`](testing.md)); everything else needs manual verification before each release, since no CI runs any of this automatically today.

## Authentication

| Scenario | Automated? |
|---|---|
| Signup with a new email → session issued | Manual |
| Login with correct / incorrect password | Manual |
| Login on a 2FA-enabled account, with / without a valid code | Manual |
| Google Sign-In, new account vs. existing account | Manual |
| Logout invalidates the session immediately (test with two tabs) | Manual |
| Password reset flow end-to-end | Manual |
| A banned account cannot log in | Manual |
| A stale (pre-logout) token is rejected by the API but may still pass the frontend edge check | Manual — this is a **known, expected** behavior, not a bug (see [`../05-api/authentication.md`](../05-api/authentication.md)) |

## Authorization / RBAC

| Scenario | Automated? |
|---|---|
| A `user` role cannot reach any `/admin/*` page or API | Manual |
| A `staff` role can view Users/Payments/Referrals/Audit-Log/Overview but cannot mutate | Manual |
| An `admin` role can mutate everything | Manual |
| `ADMIN_EMAILS` break-glass fallback grants admin even with `role: user` in the DB | Manual |

## Rentals (core business flow)

| Scenario | Automated? |
|---|---|
| Rent a number, receive a code within the window → charged | ✅ (creation logic) |
| Rent a number, no code within the window → expires, not charged | Manual (the polling/expiry timing itself is not unit-tested) |
| Provider failover on first-provider error | ✅ |
| Reject at the concurrency limit | ✅ |
| Reject above `maxPriceCents` | ✅ |
| Cancel a `WAITING` rental | ✅ |
| Cancel a resolved rental is refused | ✅ |

## Wallet

| Scenario | Automated? |
|---|---|
| Deposit request returns a valid pay address for both USDT and BTC | Manual |
| A valid signed webhook credits the balance | ✅ |
| A replayed webhook does not double-credit | ✅ |
| An invalid-signature webhook is rejected | ✅ |
| Transfer: self-transfer blocked, disabled-by-default blocked, insufficient balance blocked | ✅ |
| Transfer: successful atomic debit/credit | ✅ |

## Admin CRUD

| Scenario | Automated? |
|---|---|
| Create/edit/delete a service, FAQ item, feature, blog post | Manual |
| Ban/unban a user, adjust balance, grant role | Manual |
| Toggle a provider active/inactive and confirm routing respects it | Manual |
| Issue a manual refund, confirm `Rental.refundedAt` blocks a second refund | Manual |
| CSV export (users, payments) downloads a valid file | Manual |

## Search / Filtering / Pagination

| Scenario | Automated? |
|---|---|
| Every admin list's search box filters correctly | Manual |
| Page-size selector changes result count and resets to page 1 | Manual |

## Error Handling

| Scenario | Automated? |
|---|---|
| Every documented business-rule error code actually surfaces the right message | Partially (rentals/wallet ✅, others manual) |
| An unrecognized JSON field is rejected, not silently dropped | Manual (relies on the global `ValidationPipe` config, not covered by a dedicated test) |

## Security (manual verification, no automated scan configured)

| Scenario | Automated? |
|---|---|
| CORS rejects an unlisted origin | Manual |
| Rate limit triggers past 120 req/min/IP | Manual |
| A file/field not in a DTO is rejected | Manual |

## Explicitly Not Applicable

- Mobile app QA — no client app exists to test.
- Payment card flows — not built.
- Long-term rental / auto-renew — not built.

## Recommendation

This matrix is the natural source for a future Playwright end-to-end suite — the "Manual" rows above map almost directly to candidate test names once browser-level E2E testing is set up (**not currently configured** — see [`testing.md`](testing.md)).
