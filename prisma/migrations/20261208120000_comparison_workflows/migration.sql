CREATE TABLE "comparison_shares" (
  "id" TEXT NOT NULL,
  "token_hash" TEXT NOT NULL,
  "creator_id" TEXT NOT NULL,
  "listing_ids" JSONB NOT NULL,
  "expires_at" TIMESTAMP(3),
  "revoked_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "comparison_shares_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "comparison_shares_token_hash_key" ON "comparison_shares"("token_hash");
CREATE INDEX "comparison_shares_creator_id_idx" ON "comparison_shares"("creator_id");
ALTER TABLE "comparison_shares" ADD CONSTRAINT "comparison_shares_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "due_diligence_requests" (
  "id" TEXT NOT NULL,
  "requester_id" TEXT NOT NULL,
  "listing_id" TEXT NOT NULL,
  "service" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'awaiting_review',
  "quote_amount" DECIMAL(15,2),
  "estimated_days" INTEGER,
  "required_documents" JSONB,
  "response_note" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "due_diligence_requests_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "due_diligence_requests_requester_id_idx" ON "due_diligence_requests"("requester_id");
CREATE INDEX "due_diligence_requests_listing_id_idx" ON "due_diligence_requests"("listing_id");
ALTER TABLE "due_diligence_requests" ADD CONSTRAINT "due_diligence_requests_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "due_diligence_requests" ADD CONSTRAINT "due_diligence_requests_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "comparison_shares" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "due_diligence_requests" ENABLE ROW LEVEL SECURITY;

DROP INDEX IF EXISTS "inspection_bookings_listing_id_date_time_slot_key";
CREATE UNIQUE INDEX "inspection_bookings_active_slot_key" ON "inspection_bookings"("listing_id", "date", "time_slot") WHERE "status" <> 'cancelled';
CREATE INDEX "inspection_bookings_listing_id_date_time_slot_idx" ON "inspection_bookings"("listing_id", "date", "time_slot");
