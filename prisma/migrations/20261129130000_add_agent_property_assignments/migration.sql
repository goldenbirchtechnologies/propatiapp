ALTER TABLE "agent_invites"
  ADD COLUMN IF NOT EXISTS "property_ids" JSONB DEFAULT '[]'::jsonb;

CREATE TABLE IF NOT EXISTS "agent_property_assignments" (
  "id" TEXT NOT NULL,
  "invite_id" TEXT NOT NULL,
  "agent_id" TEXT NOT NULL,
  "property_id" TEXT NOT NULL,
  "permissions" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "scope" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'active',
  "unit_ids" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "effective_from" TIMESTAMP(3),
  "effective_until" TIMESTAMP(3),
  "accepted_at" TIMESTAMP(3),
  "revoked_at" TIMESTAMP(3),
  "revoked_by" TEXT,
  "commission_terms" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "agent_property_assignments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_agent_property_assignments_agent_property"
  ON "agent_property_assignments"("agent_id", "property_id");
CREATE INDEX IF NOT EXISTS "idx_agent_property_assignments_agent"
  ON "agent_property_assignments"("agent_id");
CREATE INDEX IF NOT EXISTS "idx_agent_property_assignments_property"
  ON "agent_property_assignments"("property_id");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'agent_property_assignments_invite_id_fkey') THEN
    ALTER TABLE "agent_property_assignments" ADD CONSTRAINT "agent_property_assignments_invite_id_fkey"
      FOREIGN KEY ("invite_id") REFERENCES "agent_invites"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'agent_property_assignments_agent_id_fkey') THEN
    ALTER TABLE "agent_property_assignments" ADD CONSTRAINT "agent_property_assignments_agent_id_fkey"
      FOREIGN KEY ("agent_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'agent_property_assignments_property_id_fkey') THEN
    ALTER TABLE "agent_property_assignments" ADD CONSTRAINT "agent_property_assignments_property_id_fkey"
      FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
