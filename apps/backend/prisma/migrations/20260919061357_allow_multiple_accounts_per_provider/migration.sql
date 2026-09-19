-- DropIndex
DROP INDEX "provider_accounts_providerName_key";

-- AlterTable
ALTER TABLE "provider_accounts" ADD COLUMN "label" TEXT;
