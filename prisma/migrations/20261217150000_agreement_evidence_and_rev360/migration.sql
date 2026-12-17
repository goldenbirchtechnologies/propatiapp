ALTER TYPE "StampDutyStatus" ADD VALUE IF NOT EXISTS 'assessment_pending';
ALTER TYPE "StampDutyStatus" ADD VALUE IF NOT EXISTS 'assessment_ready';
ALTER TYPE "StampDutyStatus" ADD VALUE IF NOT EXISTS 'adjudication_pending';
ALTER TYPE "StampDutyStatus" ADD VALUE IF NOT EXISTS 'exempt';
ALTER TYPE "StampDutyStatus" ADD VALUE IF NOT EXISTS 'exempt_confirmed';

ALTER TABLE "transactions"
  ADD COLUMN "stamp_duty_amount" BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN "line_items" JSONB;

ALTER TABLE "agreement_signatures"
  ADD COLUMN "verification_method" TEXT,
  ADD COLUMN "verification_channel" TEXT,
  ADD COLUMN "verification_destination" TEXT,
  ADD COLUMN "verification_id" TEXT,
  ADD COLUMN "verified_at" TIMESTAMP(3),
  ADD COLUMN "consent_version" TEXT;

ALTER TABLE "stamp_duty"
  ADD COLUMN "escrow_transaction_id" TEXT,
  ADD COLUMN "assessment_portal" TEXT DEFAULT 'nrs_rev360',
  ADD COLUMN "assessment_reference" TEXT,
  ADD COLUMN "assessment_url" TEXT,
  ADD COLUMN "adjudication_reference" TEXT,
  ADD COLUMN "adjudication_requested_at" TIMESTAMP(3),
  ADD COLUMN "adjudication_confirmed_at" TIMESTAMP(3),
  ADD COLUMN "exemption_reason" TEXT;

ALTER TABLE "stamp_duty_evidence"
  ADD COLUMN "adjudication_document" BYTEA,
  ADD COLUMN "adjudication_hash" TEXT;

CREATE TABLE "agreement_signature_challenges" (
  "id" TEXT NOT NULL,
  "agreement_id" TEXT NOT NULL,
  "signer_id" TEXT NOT NULL,
  "document_hash" TEXT NOT NULL,
  "code_hash" TEXT NOT NULL,
  "channel" TEXT NOT NULL,
  "destination" TEXT NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "verified_at" TIMESTAMP(3),
  "consumed_at" TIMESTAMP(3),
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "agreement_signature_challenges_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "agreement_signature_challenges_agreement_id_signer_id_document_hash_idx" ON "agreement_signature_challenges"("agreement_id", "signer_id", "document_hash");
CREATE INDEX "agreement_signature_challenges_expires_at_idx" ON "agreement_signature_challenges"("expires_at");
ALTER TABLE "agreement_signature_challenges" ADD CONSTRAINT "agreement_signature_challenges_agreement_id_fkey" FOREIGN KEY ("agreement_id") REFERENCES "agreements"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "agreement_signature_challenges" ADD CONSTRAINT "agreement_signature_challenges_signer_id_fkey" FOREIGN KEY ("signer_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "agreement_signature_challenges" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "agreement_audit_events" (
  "id" TEXT NOT NULL,
  "agreement_id" TEXT NOT NULL,
  "actor_id" TEXT,
  "action" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "ip_address" TEXT,
  "user_agent" TEXT,
  "previous_hash" TEXT,
  "event_hash" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "agreement_audit_events_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "agreement_audit_events_event_hash_key" ON "agreement_audit_events"("event_hash");
CREATE INDEX "agreement_audit_events_agreement_id_created_at_idx" ON "agreement_audit_events"("agreement_id", "created_at");
ALTER TABLE "agreement_audit_events" ADD CONSTRAINT "agreement_audit_events_agreement_id_fkey" FOREIGN KEY ("agreement_id") REFERENCES "agreements"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "agreement_audit_events" ADD CONSTRAINT "agreement_audit_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "agreement_audit_events" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "agreement_evidence_certificates" (
  "id" TEXT NOT NULL,
  "agreement_id" TEXT NOT NULL,
  "certificate_number" TEXT NOT NULL,
  "pdf_content_hash" TEXT NOT NULL,
  "certificate_hash" TEXT NOT NULL,
  "responsible_officer" TEXT NOT NULL,
  "system_description" TEXT NOT NULL,
  "certificate" BYTEA NOT NULL,
  "generated_by_id" TEXT,
  "generated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "agreement_evidence_certificates_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "agreement_evidence_certificates_agreement_id_key" ON "agreement_evidence_certificates"("agreement_id");
CREATE UNIQUE INDEX "agreement_evidence_certificates_certificate_number_key" ON "agreement_evidence_certificates"("certificate_number");
ALTER TABLE "agreement_evidence_certificates" ADD CONSTRAINT "agreement_evidence_certificates_agreement_id_fkey" FOREIGN KEY ("agreement_id") REFERENCES "agreements"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "agreement_evidence_certificates" ADD CONSTRAINT "agreement_evidence_certificates_generated_by_id_fkey" FOREIGN KEY ("generated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "agreement_evidence_certificates" ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX "stamp_duty_escrow_transaction_id_key" ON "stamp_duty"("escrow_transaction_id");
CREATE INDEX "stamp_duty_assessment_reference_idx" ON "stamp_duty"("assessment_reference");
ALTER TABLE "stamp_duty" ADD CONSTRAINT "stamp_duty_escrow_transaction_id_fkey" FOREIGN KEY ("escrow_transaction_id") REFERENCES "transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE OR REPLACE FUNCTION prevent_agreement_audit_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Agreement audit events are append-only';
END;
$$;

DROP TRIGGER IF EXISTS agreement_audit_events_append_only ON agreement_audit_events;
CREATE TRIGGER agreement_audit_events_append_only
BEFORE UPDATE OR DELETE ON agreement_audit_events
FOR EACH ROW EXECUTE FUNCTION prevent_agreement_audit_mutation();

CREATE OR REPLACE FUNCTION prevent_evidence_certificate_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.pdf_content_hash IS DISTINCT FROM NEW.pdf_content_hash OR
     OLD.certificate_hash IS DISTINCT FROM NEW.certificate_hash OR
     OLD.certificate IS DISTINCT FROM NEW.certificate OR
     OLD.certificate_number IS DISTINCT FROM NEW.certificate_number THEN
    RAISE EXCEPTION 'Evidence certificates are immutable';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS agreement_evidence_certificates_immutable ON agreement_evidence_certificates;
CREATE TRIGGER agreement_evidence_certificates_immutable
BEFORE UPDATE ON agreement_evidence_certificates
FOR EACH ROW EXECUTE FUNCTION prevent_evidence_certificate_mutation();
