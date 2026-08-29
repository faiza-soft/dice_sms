# Database Migrations

## Strategy

Prisma Migrate, with migration files committed to the repository under `apps/backend/prisma/migrations/`. Local development uses `npx prisma migrate dev`; see [`../08-devops/deployment.md`](../08-devops/deployment.md) for the production command (`migrate deploy`), which is different and must be used instead.

## Migration History (in order)

| Migration | What it added |
|---|---|
| `20260824070801_init` | Initial schema — users, services, providers, rentals, transactions, referrals, webhooks, push devices, pending deposits |
| `20260827072102_add_announcement_banner` | `announcement_banner` singleton table |
| `20260827075649_add_admin_role_and_site_settings` | `User.role`, `site_settings` singleton table |
| `20260827094555_add_faq_items` | `faq_items` |
| `20260827095435_add_features` | `features` |
| `20260827100523_add_static_pages` | `static_pages` |
| `20260827101952_add_blog_posts` | `blog_posts` |
| `20260827103822_add_password_reset_tokens` | `password_reset_tokens` |
| `20260829060436_normalize_user_email_case` | Data migration — normalizes existing email casing |
| `20260829060601_add_rental_activation_uniqueness` | Adds the `(providerAccountId, providerActivationId)` unique constraint on `rentals` |
| `20260829063345_add_auth_rbac_suggestions_features` | `Role.staff`, `email_verification_tokens`, `service_suggestions`, TOTP fields (`twoFactorSecret`/`twoFactorEnabled`), `tokenVersion` |
| `20260829080207_blog_cover_image_and_default_published` | `blog_posts.coverImageUrl`, default-published behavior |

12 migrations total, all authored between Aug 24–29, 2026 — consistent with an active, single-sprint MVP build.

## Data Migrations

Only one migration in the list above (`normalize_user_email_case`) is a data migration rather than a pure schema change — it rewrites existing `email` values rather than only altering table structure. **Requires confirmation** of its exact transformation logic before relying on it as a template for a future data migration; read its SQL directly under `apps/backend/prisma/migrations/20260829060436_normalize_user_email_case/` before reusing the pattern.

## Rollback Strategy

**Not implemented as an automated process.** Prisma Migrate does not generate down-migrations by default, and none were found in this repository. A rollback today means either:
1. Restoring the pre-migration database backup (see [`../08-devops/backup-recovery.md`](../08-devops/backup-recovery.md)), or
2. Hand-authoring and applying a new forward migration that reverses the change.

## Production Migration Considerations

Per [`../08-devops/deployment.md`](../08-devops/deployment.md) and the project's own `docs/PRODUCTION_RELEASE_CHECKLIST.md`:
- Use `npx prisma migrate deploy`, never `migrate dev`, against a production database.
- Take a backup **immediately before** running migrations — this is the one to restore from if a migration itself fails partway.
- Migrations have not yet been run against a real production database as of this writing (**the platform is not yet deployed to production** — see [`../01-overview/scope.md`](../01-overview/scope.md)).
