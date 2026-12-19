-- CreateEnum
CREATE TYPE "PartnerRequestStatus" AS ENUM ('received', 'reviewing', 'contacted', 'closed');

-- CreateTable
CREATE TABLE "partner_requests" (
    "submission_id" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "industry" TEXT NOT NULL,
    "goal" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "company" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "status" "PartnerRequestStatus" NOT NULL DEFAULT 'received',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "partner_requests_pkey" PRIMARY KEY ("submission_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "partner_requests_reference_key" ON "partner_requests"("reference");

-- CreateIndex
CREATE INDEX "partner_requests_status_created_at_idx" ON "partner_requests"("status", "created_at");

-- CreateIndex
CREATE INDEX "partner_requests_created_at_idx" ON "partner_requests"("created_at");

-- Only Prisma on the server handles the contact details. No direct Data API access.
ALTER TABLE "partner_requests" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "partner_requests" FROM anon;
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "partner_requests" FROM authenticated;
  END IF;
END $$;
