-- CreateIndex
CREATE INDEX "pending_deposits_status_createdAt_idx" ON "pending_deposits"("status", "createdAt");
