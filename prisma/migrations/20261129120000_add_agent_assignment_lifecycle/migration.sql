-- Assignment lifecycle and delegated-access metadata.
-- Additive migration: existing invitations and assignments remain valid.
ALTER TABLE "agent_invites"
  ADD COLUMN IF NOT EXISTS "unit_ids" JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "effective_from" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "effective_until" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "commission_terms" JSONB DEFAULT '{}'::jsonb;

ALTER TABLE "agent_assignments"
  ADD COLUMN IF NOT EXISTS "unit_ids" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "effective_from" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "effective_until" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "accepted_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "revoked_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "revoked_by" TEXT,
  ADD COLUMN IF NOT EXISTS "commission_terms" JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX IF NOT EXISTS "idx_agent_assignments_active_window"
  ON "agent_assignments"("agent_id", "status", "effective_until");

CREATE TABLE IF NOT EXISTS "marketing_listings" (
  "id" TEXT NOT NULL,
  "source_listing_id" TEXT NOT NULL,
  "owner_id" TEXT NOT NULL,
  "agent_id" TEXT NOT NULL,
  "assignment_id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "listing_type" "ListingType" NOT NULL,
  "price" DECIMAL(15,2) NOT NULL,
  "price_period" TEXT,
  "unit_ids" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "media" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "approval_status" TEXT NOT NULL DEFAULT 'not_required',
  "rejection_reason" TEXT,
  "slug" TEXT NOT NULL,
  "published_at" TIMESTAMP(3),
  "approved_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "marketing_listings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "marketing_listings_slug_key" ON "marketing_listings"("slug");
CREATE INDEX IF NOT EXISTS "idx_marketing_listings_agent_status" ON "marketing_listings"("agent_id", "status");
CREATE INDEX IF NOT EXISTS "idx_marketing_listings_source_type_status" ON "marketing_listings"("source_listing_id", "listing_type", "status");
CREATE INDEX IF NOT EXISTS "idx_marketing_listings_assignment" ON "marketing_listings"("assignment_id");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'marketing_listings_source_listing_id_fkey') THEN
    ALTER TABLE "marketing_listings" ADD CONSTRAINT "marketing_listings_source_listing_id_fkey"
      FOREIGN KEY ("source_listing_id") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'marketing_listings_owner_id_fkey') THEN
    ALTER TABLE "marketing_listings" ADD CONSTRAINT "marketing_listings_owner_id_fkey"
      FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'marketing_listings_agent_id_fkey') THEN
    ALTER TABLE "marketing_listings" ADD CONSTRAINT "marketing_listings_agent_id_fkey"
      FOREIGN KEY ("agent_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'marketing_listings_assignment_id_fkey') THEN
    ALTER TABLE "marketing_listings" ADD CONSTRAINT "marketing_listings_assignment_id_fkey"
      FOREIGN KEY ("assignment_id") REFERENCES "agent_assignments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "agent_leads" (
  "id" TEXT NOT NULL,
  "agent_id" TEXT NOT NULL,
  "listing_id" TEXT,
  "unit_id" TEXT,
  "name" TEXT NOT NULL,
  "email" TEXT,
  "phone" TEXT,
  "consent" BOOLEAN NOT NULL DEFAULT false,
  "source" TEXT NOT NULL DEFAULT 'manual',
  "intent" TEXT NOT NULL DEFAULT 'rent',
  "budget_min" DECIMAL(15,2),
  "budget_max" DECIMAL(15,2),
  "stage" TEXT NOT NULL DEFAULT 'new',
  "next_follow_up_at" TIMESTAMP(3),
  "notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "agent_leads_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "agent_viewings" (
  "id" TEXT NOT NULL,
  "agent_id" TEXT NOT NULL,
  "listing_id" TEXT NOT NULL,
  "unit_id" TEXT,
  "lead_id" TEXT,
  "start_at" TIMESTAMP(3) NOT NULL,
  "end_at" TIMESTAMP(3) NOT NULL,
  "timezone" TEXT NOT NULL DEFAULT 'Africa/Lagos',
  "status" TEXT NOT NULL DEFAULT 'scheduled',
  "notes" TEXT,
  "outcome" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "agent_viewings_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "idx_agent_leads_agent_stage" ON "agent_leads"("agent_id", "stage");
CREATE INDEX IF NOT EXISTS "idx_agent_leads_follow_up" ON "agent_leads"("agent_id", "next_follow_up_at");
CREATE INDEX IF NOT EXISTS "idx_agent_leads_listing" ON "agent_leads"("listing_id");
CREATE INDEX IF NOT EXISTS "idx_agent_viewings_agent_start" ON "agent_viewings"("agent_id", "start_at");
CREATE INDEX IF NOT EXISTS "idx_agent_viewings_listing_start" ON "agent_viewings"("listing_id", "start_at");
CREATE INDEX IF NOT EXISTS "idx_agent_viewings_lead" ON "agent_viewings"("lead_id");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'agent_leads_agent_id_fkey') THEN
    ALTER TABLE "agent_leads" ADD CONSTRAINT "agent_leads_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'agent_leads_listing_id_fkey') THEN
    ALTER TABLE "agent_leads" ADD CONSTRAINT "agent_leads_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'agent_leads_unit_id_fkey') THEN
    ALTER TABLE "agent_leads" ADD CONSTRAINT "agent_leads_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'agent_viewings_agent_id_fkey') THEN
    ALTER TABLE "agent_viewings" ADD CONSTRAINT "agent_viewings_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'agent_viewings_listing_id_fkey') THEN
    ALTER TABLE "agent_viewings" ADD CONSTRAINT "agent_viewings_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'agent_viewings_unit_id_fkey') THEN
    ALTER TABLE "agent_viewings" ADD CONSTRAINT "agent_viewings_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'agent_viewings_lead_id_fkey') THEN
    ALTER TABLE "agent_viewings" ADD CONSTRAINT "agent_viewings_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "agent_leads"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
