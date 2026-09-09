-- Data-only migration: rows created before 20260909054342_provider_real_credentials
-- hold the old never-real placeholder strings (see prisma/seed.ts's prior
-- values, and admin-providers.service.ts's old PLACEHOLDER_API_KEY).
-- Without this, AdminProvidersService's new hasCredentials check would
-- wrongly report these pre-existing rows as "Configured".
UPDATE "provider_accounts"
SET "apiKeyEncrypted" = NULL
WHERE "apiKeyEncrypted" IN ('not-needed-for-mock', 'not-configured', 'set-via-environment-variables');
