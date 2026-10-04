-- Admin-controlled display position for the public catalog; nullable so unordered services keep their name order.
ALTER TABLE "public"."services" ADD COLUMN "displayOrder" INTEGER;
