ALTER TABLE "org_members"
  ADD COLUMN "permissions" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN "scope" TEXT NOT NULL DEFAULT 'current',
  ADD COLUMN "property_ids" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN "include_future_properties" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "invitation_message" TEXT,
  ADD COLUMN "invitation_status" TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN "invitation_expires_at" TIMESTAMP(3),
  ADD COLUMN "invitation_revoked_at" TIMESTAMP(3);

ALTER TABLE "owner_invites"
  ADD COLUMN "permissions" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN "message" TEXT;

CREATE INDEX "idx_org_members_invitation_status" ON "org_members"("invitation_status");
CREATE INDEX "idx_org_members_invitation_expires_at" ON "org_members"("invitation_expires_at");
