# Frontend Components

## Shared Primitives (`src/components/`)

| Component | Purpose |
|---|---|
| `Modal.tsx` | Generic overlay + card wrapper, optional `subtitle`/`maxWidthClassName` |
| `TablePagination.tsx` | Prev/Next + page-size selector, shared by every paginated table |
| `StatCard.tsx` | Label/value/icon/subtext card used across dashboard and admin stat rows |
| `ToggleSwitch.tsx` | On/off switch, replacing plain text-link active/disable actions |
| `Avatar.tsx` | Initials-based (or image, if `src` provided) circular avatar, deterministic color per name |
| `icons.tsx` | Hand-authored SVG icon set (no icon library dependency) |
| `RoleGuard.tsx` | Optimistic client-side role check + redirect, backstop to the middleware |
| `SiteBanner.tsx` | Renders the public announcement banner if enabled |
| `Reveal.tsx` | Scroll-reveal animation wrapper for marketing sections |
| `GoogleSignInButton.tsx` | Loads Google Identity Services, renders the Sign-In button, posts the ID token |

## Auth &amp; Account Components

`LoginForm`, `SignupForm`, `ForgotPasswordForm`, `ResetPasswordForm`, `VerifyEmailStatus`, `TwoFactorPanel` (2FA setup/enable/disable + QR display), `ApiKeyPanel` (generate/regenerate), `DeleteAccountPanel`, `LogoutButton`.

## Dashboard Components (`components/dashboard/`)

`RentNumberButton` (service search + rent modal), `DashboardStats` (4 stat cards + chart), `ActiveRentalsTable`, `RecentActivity` (shared with the wallet page as a preview list).

## Client Feature Components (top-level, area-specific)

`WalletClient`, `HistoryClient`, `StatsClient`, `ReferralsClient` — each the "client leaf" for its corresponding server `page.tsx` (see the server/client pattern in [`../03-architecture/frontend-architecture.md`](../03-architecture/frontend-architecture.md)).

## Admin Components (`components/admin/`)

One `Admin*Client.tsx` per module (`AdminUsersClient`, `AdminServicesClient`, `AdminProvidersClient`, `AdminPaymentsClient`, `AdminReferralsClient`, `AdminSuggestionsClient`, `AdminAuditLogClient`, `AdminBlogClient`, `AdminFaqClient`, `AdminFeaturesClient`, `AdminPagesClient`, `AdminCmsClient`, `AdminSettingsClient`, `AdminContactMessagesClient` — view/reply for `/admin/cms/contact`), plus `AdminSidebar` (now has a "Contact Messages" nav item pointing at `/admin/cms/contact`), `AdminTopBar`, `AdminEmptyState` (used by the still-empty Fraud &amp; Risk page), and `RichTextEditor` (Tiptap-based, used by the blog editor).

## Marketing Components (`components/marketing/`)

Landing-page-specific pieces: `HeroVisual`, `MagneticButton`, `FaqAccordion`, `CodeSnippet`, `ScrollParallax`, `SectionDivider`, plus `Logo`, `PageHeader`, `SiteHeader` used across every public page.

## Composition Pattern

Every admin `Admin*Client.tsx` follows the same established shape: search input (left) + Add button (right, for create-capable resources) + sticky-header scrollable table + bottom `TablePagination`, with mutating table actions gated behind `canMutate = role !== 'staff'` in the component itself (a UX mirror of the backend's own `@Roles('admin')` restriction, not a replacement for it).
