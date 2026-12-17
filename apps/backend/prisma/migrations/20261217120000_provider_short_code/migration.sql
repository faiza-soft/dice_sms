-- AlterTable
ALTER TABLE "users" ADD COLUMN     "showProviderCode" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "provider_accounts" ADD COLUMN     "shortCode" TEXT;

-- Starting codes; editable from Admin > Providers.
UPDATE "provider_accounts" SET "shortCode" = 'G' WHERE "providerName" = 'getatext';
UPDATE "provider_accounts" SET "shortCode" = 'T' WHERE "providerName" = 'tellabot';
UPDATE "provider_accounts" SET "shortCode" = 'D' WHERE "providerName" = 'durian-rcs';
