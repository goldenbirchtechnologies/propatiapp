-- These steps are written by markStepDone(), but their per-step flags were
-- absent from the Prisma model and database. Agents hit this first when saving
-- services; landlord portfolio and estate-manager capabilities had the same
-- latent failure.
ALTER TABLE "user_onboardings"
  ADD COLUMN IF NOT EXISTS "landlord_portfolio_done" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "agent_services_done" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "estate_capabilities_done" BOOLEAN NOT NULL DEFAULT false;
