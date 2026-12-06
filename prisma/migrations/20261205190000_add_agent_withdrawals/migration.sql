-- Agent withdrawals use the existing commission wallet as the balance source.
-- reserved_balance prevents concurrent requests from spending the same funds.
ALTER TABLE "wallets"
  ADD COLUMN "reserved_balance" DECIMAL(14, 2) NOT NULL DEFAULT 0;

ALTER TABLE "paystack_accounts"
  ADD COLUMN "payout_bank_code" TEXT,
  ADD COLUMN "payout_verified_at" TIMESTAMP(3);

CREATE TYPE "AgentWithdrawalStatus" AS ENUM (
  'reserved',
  'processing',
  'success',
  'failed',
  'reversed'
);

CREATE TABLE "agent_withdrawals" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "wallet_id" TEXT NOT NULL,
  "idempotency_key" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "amount" DECIMAL(14, 2) NOT NULL,
  "fee" DECIMAL(14, 2) NOT NULL DEFAULT 0,
  "net_amount" DECIMAL(14, 2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'NGN',
  "status" "AgentWithdrawalStatus" NOT NULL DEFAULT 'reserved',
  "recipient_code" TEXT NOT NULL,
  "bank_name" TEXT NOT NULL,
  "bank_code" TEXT,
  "account_last4" TEXT NOT NULL,
  "paystack_transfer_code" TEXT,
  "paystack_status" TEXT,
  "failure_reason" TEXT,
  "retryable" BOOLEAN NOT NULL DEFAULT false,
  "initiated_at" TIMESTAMP(3),
  "settled_at" TIMESTAMP(3),
  "reversed_at" TIMESTAMP(3),
  "provider_response" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "agent_withdrawals_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "agent_withdrawal_events" (
  "id" TEXT NOT NULL,
  "withdrawal_id" TEXT NOT NULL,
  "event_key" TEXT NOT NULL,
  "event_type" TEXT NOT NULL,
  "provider_event_id" TEXT,
  "status" TEXT NOT NULL,
  "payload" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "agent_withdrawal_events_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "agent_withdrawals_reference_key"
  ON "agent_withdrawals"("reference");
CREATE UNIQUE INDEX "agent_withdrawals_paystack_transfer_code_key"
  ON "agent_withdrawals"("paystack_transfer_code");
CREATE UNIQUE INDEX "agent_withdrawals_user_idempotency_key"
  ON "agent_withdrawals"("user_id", "idempotency_key");
CREATE INDEX "idx_agent_withdrawals_user_status"
  ON "agent_withdrawals"("user_id", "status", "created_at");
CREATE INDEX "idx_agent_withdrawals_status_created"
  ON "agent_withdrawals"("status", "created_at");
CREATE INDEX "idx_agent_withdrawals_wallet"
  ON "agent_withdrawals"("wallet_id");

CREATE UNIQUE INDEX "agent_withdrawal_events_withdrawal_event_key"
  ON "agent_withdrawal_events"("withdrawal_id", "event_key");
CREATE INDEX "idx_agent_withdrawal_events_provider"
  ON "agent_withdrawal_events"("provider_event_id");

ALTER TABLE "agent_withdrawals"
  ADD CONSTRAINT "agent_withdrawals_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "agent_withdrawals"
  ADD CONSTRAINT "agent_withdrawals_wallet_id_fkey"
  FOREIGN KEY ("wallet_id") REFERENCES "wallets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "agent_withdrawal_events"
  ADD CONSTRAINT "agent_withdrawal_events_withdrawal_id_fkey"
  FOREIGN KEY ("withdrawal_id") REFERENCES "agent_withdrawals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- These are financial records and must only be reached through authenticated,
-- server-side APIs. No Data API policies are intentionally created.
ALTER TABLE "agent_withdrawals" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "agent_withdrawal_events" ENABLE ROW LEVEL SECURITY;
