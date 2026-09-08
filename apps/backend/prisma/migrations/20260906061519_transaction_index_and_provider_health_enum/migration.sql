-- CreateEnum
CREATE TYPE "ProviderHealthStatus" AS ENUM ('unknown', 'healthy', 'degraded', 'down');

-- AlterTable: cast the existing free-text column into the new enum, preserving
-- current values (only 'unknown'/'healthy' exist today, both valid labels).
ALTER TABLE "provider_accounts" ALTER COLUMN "healthStatus" DROP DEFAULT;
ALTER TABLE "provider_accounts" ALTER COLUMN "healthStatus" TYPE "ProviderHealthStatus" USING "healthStatus"::"ProviderHealthStatus";
ALTER TABLE "provider_accounts" ALTER COLUMN "healthStatus" SET DEFAULT 'unknown';

-- CreateIndex: backs the Wallet page's per-tab history query (userId + type + createdAt).
CREATE INDEX "transactions_userId_type_createdAt_idx" ON "transactions"("userId", "type", "createdAt");
