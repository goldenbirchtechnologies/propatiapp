ALTER TABLE "landlord_disbursements"
  ADD COLUMN "tax_base_kobo" BIGINT,
  ADD COLUMN "tax_rule_version" TEXT,
  ADD COLUMN "wht_exemption" TEXT;

CREATE TABLE "collection_tax_assessments" (
  "source_id" TEXT NOT NULL,
  "invoice_total_kobo" BIGINT NOT NULL,
  "vat_kobo" BIGINT NOT NULL,
  "reimbursement_kobo" BIGINT NOT NULL,
  "taxable_base_kobo" BIGINT NOT NULL,
  "payer_required_to_withhold" BOOLEAN NOT NULL,
  "payer_small_company" BOOLEAN NOT NULL,
  "monthly_transaction_value_kobo" BIGINT,
  "recipient_kind" TEXT NOT NULL,
  "recipient_residency" TEXT NOT NULL,
  "recipient_tin_valid" BOOLEAN NOT NULL,
  "tax_date" TIMESTAMP(3) NOT NULL,
  "rule_version" TEXT NOT NULL,
  "standard_rate" DECIMAL(8,4) NOT NULL,
  "applied_rate" DECIMAL(8,4) NOT NULL,
  "exemption" TEXT,
  "evidence_reference" TEXT NOT NULL,
  "reviewed_by_id" TEXT NOT NULL,
  "reviewed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "collection_tax_assessments_pkey" PRIMARY KEY ("source_id"),
  CONSTRAINT "collection_tax_assessments_amounts_check" CHECK (
    "invoice_total_kobo" > 0 AND "vat_kobo" >= 0 AND
    "reimbursement_kobo" >= 0 AND "taxable_base_kobo" > 0 AND
    "taxable_base_kobo" + "vat_kobo" + "reimbursement_kobo" = "invoice_total_kobo" AND
    ("monthly_transaction_value_kobo" IS NULL OR "monthly_transaction_value_kobo" >= 0) AND
    "standard_rate" >= 0 AND "applied_rate" >= 0
  )
);

CREATE INDEX "collection_tax_assessments_reviewed_at_idx" ON "collection_tax_assessments"("reviewed_at");
ALTER TABLE "collection_tax_assessments" ADD CONSTRAINT "collection_tax_assessments_source_id_fkey"
  FOREIGN KEY ("source_id") REFERENCES "transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "collection_tax_assessments" ADD CONSTRAINT "collection_tax_assessments_reviewed_by_id_fkey"
  FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Only the role-checked server API may review tax evidence or create a transfer.
ALTER TABLE "collection_tax_assessments" ENABLE ROW LEVEL SECURITY;
