-- The original property space backfill reads both columns.
ALTER TABLE "listings"
  ADD COLUMN IF NOT EXISTS "country_id" TEXT REFERENCES "countries"("code") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD COLUMN IF NOT EXISTS "jurisdiction_id" TEXT REFERENCES "jurisdictions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
