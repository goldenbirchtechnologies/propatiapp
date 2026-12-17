-- Allow a lightweight rental application before full tenant screening.
ALTER TABLE "applications"
  ADD COLUMN "move_in_date" TIMESTAMPTZ,
  ADD COLUMN "occupants" INTEGER,
  ADD COLUMN "monthly_budget" BIGINT,
  ADD COLUMN "requested_info" JSONB,
  ADD COLUMN "requested_info_due_at" TIMESTAMPTZ;
