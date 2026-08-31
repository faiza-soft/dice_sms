-- CreateIndex
CREATE INDEX "fraud_flags_userId_type_status_idx" ON "fraud_flags"("userId", "type", "status");

-- CreateIndex
CREATE INDEX "rentals_serviceId_idx" ON "rentals"("serviceId");

-- CreateIndex
CREATE INDEX "rentals_isLtr_status_expiresAt_idx" ON "rentals"("isLtr", "status", "expiresAt");

-- CreateIndex
CREATE INDEX "rentals_createdAt_idx" ON "rentals"("createdAt");

-- CreateIndex
CREATE INDEX "sms_codes_rentalId_idx" ON "sms_codes"("rentalId");

-- CreateIndex
CREATE INDEX "webhooks_userId_idx" ON "webhooks"("userId");
