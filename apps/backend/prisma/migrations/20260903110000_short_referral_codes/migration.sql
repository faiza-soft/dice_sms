-- Replaces the 25-character cuid referral codes with short, human-typable
-- ones (8 uppercase hex chars, e.g. "A3F92B7C"). The signup form now offers
-- a referral-code input people type by hand, which a cuid made impractical.
--
-- Uppercase hex is deliberate: it contains no O/I/L, so it can't be confused
-- with 0/1 when read aloud or copied off a screen.
--
-- Existing codes are replaced, not kept alongside — any referral link already
-- shared with an old cuid code stops resolving after this runs.

DO $$
DECLARE
  target RECORD;
  new_code TEXT;
BEGIN
  FOR target IN SELECT id FROM "users" LOOP
    LOOP
      new_code := upper(substr(md5(random()::text || target.id), 1, 8));
      EXIT WHEN NOT EXISTS (SELECT 1 FROM "users" WHERE "referralCode" = new_code);
    END LOOP;
    UPDATE "users" SET "referralCode" = new_code WHERE id = target.id;
  END LOOP;
END $$;

-- Codes are generated in application code from here on (see
-- generateReferralCode in auth.service.ts), so the cuid default goes away.
ALTER TABLE "users" ALTER COLUMN "referralCode" DROP DEFAULT;
