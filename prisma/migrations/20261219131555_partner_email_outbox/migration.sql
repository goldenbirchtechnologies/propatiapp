BEGIN;
ALTER TABLE "partner_requests" ADD COLUMN "language" TEXT NOT NULL DEFAULT 'en';

CREATE TABLE "partner_emails" (
    "id" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "status" "PartnerRequestStatus" NOT NULL,
    "confirmation" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "due_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_at" TIMESTAMP(3),

    CONSTRAINT "partner_emails_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "partner_emails_reference_fkey" FOREIGN KEY ("reference")
        REFERENCES "partner_requests"("reference") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "partner_emails_sent_at_due_at_idx" ON "partner_emails"("sent_at", "due_at");
CREATE INDEX "partner_emails_reference_created_at_idx" ON "partner_emails"("reference", "created_at");
ALTER TABLE "partner_emails" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "partner_emails" FROM anon;
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "partner_emails" FROM authenticated;
  END IF;
END $$;
COMMIT;
