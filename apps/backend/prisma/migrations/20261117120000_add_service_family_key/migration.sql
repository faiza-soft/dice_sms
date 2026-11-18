ALTER TABLE "public"."services" ADD COLUMN "familyKey" TEXT;
CREATE INDEX "services_familyKey_idx" ON "public"."services"("familyKey");
