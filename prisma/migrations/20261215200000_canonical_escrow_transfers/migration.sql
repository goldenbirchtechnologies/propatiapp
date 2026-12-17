CREATE TYPE "EscrowTransferKind" AS ENUM ('payee', 'agent');
CREATE TYPE "EscrowTransferStatus" AS ENUM ('pending', 'submitting', 'submitted', 'success', 'failed', 'reversed');

CREATE TABLE "escrow_transfers" (
    "id" TEXT NOT NULL,
    "transaction_id" TEXT NOT NULL,
    "beneficiary_id" TEXT NOT NULL,
    "kind" "EscrowTransferKind" NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "provider_reference" TEXT NOT NULL,
    "recipient_code" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'NGN',
    "status" "EscrowTransferStatus" NOT NULL DEFAULT 'pending',
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "transfer_code" TEXT,
    "provider_status" TEXT,
    "provider_response" JSONB,
    "failure_reason" TEXT,
    "retryable" BOOLEAN NOT NULL DEFAULT false,
    "initiated_at" TIMESTAMP(3),
    "settled_at" TIMESTAMP(3),
    "reversed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "escrow_transfers_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "escrow_transfers_idempotency_key_key" ON "escrow_transfers"("idempotency_key");
CREATE UNIQUE INDEX "escrow_transfers_provider_reference_key" ON "escrow_transfers"("provider_reference");
CREATE UNIQUE INDEX "escrow_transfers_transfer_code_key" ON "escrow_transfers"("transfer_code");
CREATE UNIQUE INDEX "escrow_transfers_transaction_id_kind_key" ON "escrow_transfers"("transaction_id", "kind");
CREATE INDEX "idx_escrow_transfers_status_updated" ON "escrow_transfers"("status", "updated_at");
CREATE INDEX "idx_escrow_transfers_transaction" ON "escrow_transfers"("transaction_id");

ALTER TABLE "escrow_transfers"
  ADD CONSTRAINT "escrow_transfers_transaction_id_fkey"
  FOREIGN KEY ("transaction_id") REFERENCES "transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "escrow_transfers"
  ADD CONSTRAINT "escrow_transfers_beneficiary_id_fkey"
  FOREIGN KEY ("beneficiary_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "escrow_transfers" ENABLE ROW LEVEL SECURITY;
