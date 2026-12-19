ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "unit_id" TEXT;

CREATE INDEX IF NOT EXISTS "idx_bookings_unit" ON "bookings"("unit_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'bookings_unit_id_fkey'
  ) THEN
    ALTER TABLE "bookings"
      ADD CONSTRAINT "bookings_unit_id_fkey"
      FOREIGN KEY ("unit_id") REFERENCES "units"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
