-- Provider-backed credential proofs. Raw NIN/BVN/TIN values are deliberately
-- not stored in this table.
CREATE TYPE "VerifiedCredentialType" AS ENUM ('nin', 'bvn', 'tin');

CREATE TABLE "verified_credentials" (
  "id" TEXT NOT NULL,
  "user_id" TEXT,
  "legal_subject_id" TEXT,
  "type" "VerifiedCredentialType" NOT NULL,
  "provider" VARCHAR(40) NOT NULL DEFAULT 'dojah',
  "provider_reference" VARCHAR(160),
  "value_hash" VARCHAR(128),
  "masked_value" VARCHAR(80),
  "status" "KycStatus" NOT NULL DEFAULT 'approved',
  "consent_at" TIMESTAMP(3),
  "verified_at" TIMESTAMP(3),
  "expires_at" TIMESTAMP(3),
  "metadata" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "verified_credentials_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "uq_verified_credentials_user_type"
  ON "verified_credentials"("user_id", "type");
CREATE UNIQUE INDEX "uq_verified_credentials_subject_type"
  ON "verified_credentials"("legal_subject_id", "type");
CREATE INDEX "idx_verified_credentials_provider_ref"
  ON "verified_credentials"("provider_reference");
CREATE UNIQUE INDEX "verified_credentials_value_hash_key"
  ON "verified_credentials"("value_hash");

ALTER TABLE "verified_credentials"
  ADD CONSTRAINT "verified_credentials_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "verified_credentials"
  ADD CONSTRAINT "verified_credentials_legal_subject_id_fkey"
  FOREIGN KEY ("legal_subject_id") REFERENCES "legal_subjects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "verification_attempts"
  ADD COLUMN "purpose" VARCHAR(30) NOT NULL DEFAULT 'identity';

ALTER TABLE "business_verifications"
  ADD COLUMN "provider" VARCHAR(40),
  ADD COLUMN "provider_reference" VARCHAR(160),
  ADD COLUMN "provider_payload_hash" VARCHAR(128),
  ADD COLUMN "match_score" INTEGER,
  ADD COLUMN "verified_company_name" TEXT,
  ADD COLUMN "verified_status" TEXT,
  ADD COLUMN "verified_address" TEXT;
