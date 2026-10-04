-- Admin-set brand icon per service; nullable so existing rows keep the built-in fallback.
ALTER TABLE "public"."services" ADD COLUMN "iconUrl" TEXT;
