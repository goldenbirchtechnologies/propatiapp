CREATE TABLE "landlord_disbursements" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "source_id" TEXT NOT NULL,
    "manager_id" TEXT NOT NULL,
    "landlord_id" TEXT NOT NULL,
    "destination_wallet_id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "gross_kobo" BIGINT NOT NULL,
    "retainer_kobo" BIGINT NOT NULL,
    "wht_kobo" BIGINT NOT NULL,
    "net_kobo" BIGINT NOT NULL,
    "retainer_type" TEXT NOT NULL,
    "retainer_value" DECIMAL(12,4) NOT NULL,
    "wht_rate" DECIMAL(8,4) NOT NULL,
    "tax_base" TEXT NOT NULL,
    "narrative" TEXT NOT NULL,
    "purpose" TEXT,
    "internal_notes" TEXT,
    "initiated_by_id" TEXT NOT NULL,
    "approved_by_id" TEXT,
    "approved_at" TIMESTAMP(3),
    "processed_at" TIMESTAMP(3),
    "failed_reason" TEXT,
    "manager_entry_id" TEXT,
    "landlord_entry_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "landlord_disbursements_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "landlord_disbursements_reference_key" ON "landlord_disbursements"("reference");
CREATE UNIQUE INDEX "landlord_disbursements_idempotency_key_key" ON "landlord_disbursements"("idempotency_key");
CREATE UNIQUE INDEX "landlord_disbursements_manager_entry_id_key" ON "landlord_disbursements"("manager_entry_id");
CREATE UNIQUE INDEX "landlord_disbursements_landlord_entry_id_key" ON "landlord_disbursements"("landlord_entry_id");
CREATE INDEX "landlord_disbursements_manager_id_created_at_idx" ON "landlord_disbursements"("manager_id", "created_at");
CREATE INDEX "landlord_disbursements_source_id_status_idx" ON "landlord_disbursements"("source_id", "status");
CREATE INDEX "landlord_disbursements_landlord_id_created_at_idx" ON "landlord_disbursements"("landlord_id", "created_at");

ALTER TABLE "landlord_disbursements" ADD CONSTRAINT "landlord_disbursements_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "landlord_disbursements" ADD CONSTRAINT "landlord_disbursements_manager_id_fkey" FOREIGN KEY ("manager_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "landlord_disbursements" ADD CONSTRAINT "landlord_disbursements_landlord_id_fkey" FOREIGN KEY ("landlord_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "landlord_disbursements" ADD CONSTRAINT "landlord_disbursements_destination_wallet_id_fkey" FOREIGN KEY ("destination_wallet_id") REFERENCES "wallets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "landlord_disbursements" ADD CONSTRAINT "landlord_disbursements_amounts_check"
CHECK ("gross_kobo" > 0 AND "retainer_kobo" >= 0 AND "wht_kobo" >= 0 AND "net_kobo" > 0 AND "gross_kobo" = "retainer_kobo" + "wht_kobo" + "net_kobo");

-- Only the server-side Prisma connection accesses these rows. The Supabase Data API
-- has no direct client policy for creating or approving financial transfers.
ALTER TABLE "landlord_disbursements" ENABLE ROW LEVEL SECURITY;
