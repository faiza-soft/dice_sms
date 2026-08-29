-- Email is a case-insensitive identifier throughout the app's documented
-- business rules (BR-042(b) self-transfer check, BR-060 admin-email match)
-- but signup/login/transfer-recipient lookups compared the raw value.
-- Application code (see NormalizeEmail decorator) now lowercases every
-- email DTO field before it reaches the database — this migration brings
-- existing rows in line and adds a CHECK constraint so the invariant holds
-- even if a future code path forgets to normalize.

UPDATE "users" SET "email" = LOWER("email") WHERE "email" <> LOWER("email");

ALTER TABLE "users" ADD CONSTRAINT "users_email_lowercase" CHECK ("email" = LOWER("email"));
