-- Extended, non-sensitive onboarding draft for the agent dashboard workflow.
-- Identity numbers and payout account numbers remain in their existing
-- provider-verified/encrypted fields and are never copied into this JSON.
ALTER TABLE "agent_profiles"
  ADD COLUMN IF NOT EXISTS "onboarding_details" JSONB,
  ADD COLUMN IF NOT EXISTS "application_reference" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "agent_profiles_application_reference_key"
  ON "agent_profiles" ("application_reference");
