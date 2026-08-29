-- A given provider account should never be able to back two different
-- Rental rows for the same activation — that would mean either double
-- billing or the same SMS code getting attributed to two rentals. No
-- application code path currently relies on being able to create such a
-- duplicate, so this closes a real (if unexercised) data-integrity gap.

CREATE UNIQUE INDEX "rentals_providerAccountId_providerActivationId_key"
  ON "rentals" ("providerAccountId", "providerActivationId");
