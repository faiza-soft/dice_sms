-- AlterTable
ALTER TABLE "two_factor_codes" ADD COLUMN     "failedAttempts" INTEGER NOT NULL DEFAULT 0;
