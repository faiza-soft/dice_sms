-- CreateEnum
CREATE TYPE "FraudFlagType" AS ENUM ('SHARED_SIGNUP_IP', 'RENTAL_VELOCITY');

-- CreateEnum
CREATE TYPE "FraudFlagStatus" AS ENUM ('OPEN', 'DISMISSED');

-- CreateTable
CREATE TABLE "fraud_flags" (
    "id" TEXT NOT NULL,
    "type" "FraudFlagType" NOT NULL,
    "userId" TEXT NOT NULL,
    "detail" TEXT NOT NULL,
    "meta" JSONB,
    "status" "FraudFlagStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),

    CONSTRAINT "fraud_flags_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "fraud_flags_status_createdAt_idx" ON "fraud_flags"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "fraud_flags" ADD CONSTRAINT "fraud_flags_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
