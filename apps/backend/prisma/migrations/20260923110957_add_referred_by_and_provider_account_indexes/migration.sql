-- CreateIndex
CREATE INDEX "provider_service_map_providerAccountId_idx" ON "provider_service_map"("providerAccountId");

-- CreateIndex
CREATE INDEX "users_referredById_idx" ON "users"("referredById");
