-- CreateIndex
CREATE INDEX "notifications_userId_readAt_idx" ON "notifications"("userId", "readAt");

-- CreateIndex
CREATE INDEX "referrals_createdAt_idx" ON "referrals"("createdAt");

-- CreateIndex
CREATE INDEX "users_createdAt_idx" ON "users"("createdAt");

-- AlterTable
ALTER TABLE "transactions" ADD COLUMN "rentalId" TEXT;

-- Backfill: existing RENTAL_CHARGE/RENTAL_REFUND/REFERRAL_COMMISSION rows
-- already carry rentalId inside the meta JSON — copy it into the new real
-- column so historical refund lookups keep working. Rows with no
-- meta.rentalId (DEPOSIT/TRANSFER_IN/TRANSFER_OUT/ADMIN_ADJUSTMENT) are
-- left NULL, which is correct.
UPDATE "transactions" SET "rentalId" = "meta"->>'rentalId' WHERE "meta"->>'rentalId' IS NOT NULL;

-- CreateIndex
CREATE INDEX "transactions_rentalId_type_idx" ON "transactions"("rentalId", "type");

-- CreateIndex
CREATE INDEX "transactions_type_createdAt_idx" ON "transactions"("type", "createdAt");

-- Partial unique index (docs/AUDIT_FINDINGS_2026-09-13.md #4.7): Prisma's
-- schema DSL cannot express a filtered unique constraint, so this exists
-- only here, not as an in-schema @@unique. Makes FraudDetectionCron's
-- documented "no duplicate OPEN flag" guarantee an actual DB constraint
-- instead of only a findFirst-then-create check racy under concurrent
-- ticks/replicas. Scoped to OPEN only — a user can still have any number
-- of DISMISSED flags of the same type over time.
CREATE UNIQUE INDEX "fraud_flags_open_user_type_key" ON "fraud_flags"("userId", "type") WHERE "status" = 'OPEN';
