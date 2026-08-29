# Administrator Guide

## Logging In

Go to `/login` and sign in with an account that has `role: admin` (or `role: staff` for read-only access), or an email listed in the `ADMIN_EMAILS` environment variable. You'll land on `/admin` — everyone else is redirected away from this area automatically.

## Dashboard (`/admin`)

The Overview page shows total users, currently active rentals, today's revenue, and the primary provider's live balance/health — a live snapshot, refreshed on load.

## Managing Services &amp; Pricing (`/admin/services`)

Add a service with a name, code, and retail price, then map it to a provider account with that provider's wholesale cost. The retail price is what users pay; the wholesale cost is only used internally to show your margin — it is never shown to a user.

## Managing Users (`/admin/users`)

Search/paginate the user list. Click into an action to:
- **Adjust balance** — enter a positive or negative amount; this both credits/debits the user's wallet and writes an audit-log entry.
- **Ban / unban** — a banned user cannot log in or use the API.
- **Override rental limit** — raise or lower the default 20-active-rental cap for this specific account.
- **Grant/revoke admin or staff** — only an `admin` account can do this; `staff` can view this page but not change anything on it.

## Managing Providers (`/admin/providers`)

Toggle a provider account active/inactive and set its priority (lower number = tried first). This takes effect immediately — the rental-creation flow reads live provider state, not a cached list.

## Payments (`/admin/payments`)

View every transaction across every user, filterable and exportable to CSV. To refund a rental, find it and issue a manual refund — the system prevents refunding the same rental twice.

## Content (CMS)

- **Blog** (`/admin/cms/blog`) — write in the rich-text editor (supports Notion-style Markdown shortcuts like `# `, `**bold**`, `- `). A slug is generated automatically from the title; posts publish immediately by default — use the on/off toggle in the table to take one down without deleting it.
- **FAQ / Features** (`/admin/cms/faq`, `/admin/cms/features`) — simple ordered lists with an active toggle.
- **Pages** (`/admin/cms/pages`) — edit the content of static pages like About/Terms/Privacy.
- **Announcement Banner** (`/admin/cms`) — a site-wide message shown to every visitor when enabled.

## Fraud &amp; Risk (`/admin/fraud`)

Not built yet — this page is intentionally empty (labeled "Phase 2" in the app itself). Use the Users page's ban/adjust tools for any manual intervention needed today.

## Audit Log (`/admin/audit-log`)

Every sensitive action taken by any admin — balance adjustments, bans, role grants, refunds — is recorded here with who did it, when, and why. Both admin and staff can view it.

## Settings (`/admin/settings`)

Set the site name and support email, and manage which accounts have admin access (in addition to the `ADMIN_EMAILS` environment-variable fallback, which always works regardless of what's configured here).
