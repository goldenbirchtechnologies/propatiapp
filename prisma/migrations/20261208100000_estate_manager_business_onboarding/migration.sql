-- Estate manager business verification is separate from personal onboarding.
ALTER TYPE "BusinessVerificationStatus" ADD VALUE IF NOT EXISTS 'under_review';
ALTER TYPE "BusinessVerificationStatus" ADD VALUE IF NOT EXISTS 'action_required';
ALTER TYPE "BusinessVerificationStatus" ADD VALUE IF NOT EXISTS 'expired';

ALTER TABLE "estate_manager_profiles"
  ADD COLUMN IF NOT EXISTS "onboarding_details" JSONB;
