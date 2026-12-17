CREATE TABLE "tenancy_security_deposits" (
    "id" TEXT NOT NULL,
    "agreement_id" TEXT NOT NULL,
    "transaction_id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "landlord_id" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "refund_amount" BIGINT NOT NULL DEFAULT 0,
    "refunded_amount" BIGINT NOT NULL DEFAULT 0,
    "deduction_amount" BIGINT NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'NGN',
    "status" VARCHAR(40) NOT NULL DEFAULT 'held',
    "refund_reason" TEXT,
    "failure_reason" TEXT,
    "provider_refund_reference" VARCHAR(160),
    "provider_refund_id" VARCHAR(160),
    "provider_refund_status" VARCHAR(40),
    "refund_requested_at" TIMESTAMP(3),
    "refund_initiated_at" TIMESTAMP(3),
    "refunded_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tenancy_security_deposits_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "tenancy_security_deposits_agreement_id_key" ON "tenancy_security_deposits"("agreement_id");
CREATE UNIQUE INDEX "tenancy_security_deposits_transaction_id_key" ON "tenancy_security_deposits"("transaction_id");
CREATE UNIQUE INDEX "tenancy_security_deposits_provider_refund_reference_key" ON "tenancy_security_deposits"("provider_refund_reference");
CREATE UNIQUE INDEX "tenancy_security_deposits_provider_refund_id_key" ON "tenancy_security_deposits"("provider_refund_id");
CREATE INDEX "idx_tenancy_deposits_tenant_status" ON "tenancy_security_deposits"("tenant_id", "status");
CREATE INDEX "idx_tenancy_deposits_landlord_status" ON "tenancy_security_deposits"("landlord_id", "status");

ALTER TABLE "tenancy_security_deposits" ADD CONSTRAINT "tenancy_security_deposits_agreement_id_fkey" FOREIGN KEY ("agreement_id") REFERENCES "agreements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tenancy_security_deposits" ADD CONSTRAINT "tenancy_security_deposits_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tenancy_security_deposits" ADD CONSTRAINT "tenancy_security_deposits_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tenancy_security_deposits" ADD CONSTRAINT "tenancy_security_deposits_landlord_id_fkey" FOREIGN KEY ("landlord_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
