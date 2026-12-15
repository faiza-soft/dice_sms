-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'DEPOSIT_NEEDS_REVIEW';

-- AlterEnum
ALTER TYPE "DepositStatus" ADD VALUE 'REVIEW';

-- AlterTable
ALTER TABLE "pending_deposits" ADD COLUMN     "checkoutUrl" TEXT,
ADD COLUMN     "gateway" TEXT NOT NULL DEFAULT 'merchant',
ADD COLUMN     "reportedAmountCents" INTEGER,
ADD COLUMN     "reviewedAt" TIMESTAMP(3),
ADD COLUMN     "reviewedByAdminId" TEXT;

-- CreateTable
CREATE TABLE "payment_gateway_configs" (
    "id" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "merchantId" TEXT,
    "apiKeyEncrypted" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_gateway_configs_pkey" PRIMARY KEY ("id")
);
