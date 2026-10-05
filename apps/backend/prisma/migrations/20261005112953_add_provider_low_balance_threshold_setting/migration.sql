-- AlterTable
ALTER TABLE "site_settings" ADD COLUMN     "providerLowBalanceThresholdCents" INTEGER NOT NULL DEFAULT 500;
