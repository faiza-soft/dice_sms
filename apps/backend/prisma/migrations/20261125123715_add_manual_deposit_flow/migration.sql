-- CreateEnum
CREATE TYPE "ManualDepositStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'MANUAL_DEPOSIT_SUBMITTED';
ALTER TYPE "NotificationType" ADD VALUE 'MANUAL_DEPOSIT_APPROVED';
ALTER TYPE "NotificationType" ADD VALUE 'MANUAL_DEPOSIT_REJECTED';

-- AlterTable
ALTER TABLE "site_settings" ADD COLUMN     "depositMode" TEXT NOT NULL DEFAULT 'automatic';

-- CreateTable
CREATE TABLE "manual_deposit_networks" (
    "id" TEXT NOT NULL,
    "coin" TEXT NOT NULL,
    "network" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "qrImageUrl" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "manual_deposit_networks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "manual_deposits" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "networkId" TEXT NOT NULL,
    "claimedAmountCents" INTEGER NOT NULL,
    "reference" TEXT,
    "status" "ManualDepositStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedByAdminId" TEXT,
    "reviewNote" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "manual_deposits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "manual_deposits_status_createdAt_idx" ON "manual_deposits"("status", "createdAt");

-- CreateIndex
CREATE INDEX "manual_deposits_userId_createdAt_idx" ON "manual_deposits"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "manual_deposits" ADD CONSTRAINT "manual_deposits_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manual_deposits" ADD CONSTRAINT "manual_deposits_networkId_fkey" FOREIGN KEY ("networkId") REFERENCES "manual_deposit_networks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
