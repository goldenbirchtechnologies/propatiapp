CREATE TABLE "stamp_duty_evidence" (
  "stamp_duty_id" TEXT PRIMARY KEY REFERENCES "stamp_duty"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "order_id" TEXT NOT NULL UNIQUE,
  "mode" TEXT NOT NULL,
  "service_id" TEXT NOT NULL,
  "payer_id" TEXT NOT NULL,
  "rrr" TEXT UNIQUE,
  "certificate" BYTEA,
  "reviewed_by" TEXT,
  "stamped_pdf" BYTEA,
  "stamped_hash" TEXT,
  "proof_key" TEXT UNIQUE
);
ALTER TABLE "stamp_duty_evidence" ENABLE ROW LEVEL SECURITY;
