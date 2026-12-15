-- Restore the base table expected by the estate invitation access migration.
DO $$
BEGIN
  IF to_regtype('"OwnerInviteStatus"') IS NULL THEN
    CREATE TYPE "OwnerInviteStatus" AS ENUM ('pending', 'accepted', 'revoked');
  END IF;
  IF to_regclass('public.owner_invites') IS NULL THEN
    CREATE TABLE "owner_invites" (
      "id" TEXT PRIMARY KEY,
      "org_id" TEXT REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      "listing_id" TEXT NOT NULL REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      "estate_manager_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
      "owner_id" TEXT REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
      "email" TEXT NOT NULL,
      "token" TEXT NOT NULL UNIQUE,
      "status" "OwnerInviteStatus" NOT NULL DEFAULT 'pending',
      "accepted_at" TIMESTAMP(3),
      "revoked_at" TIMESTAMP(3),
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(3) NOT NULL
    );
    ALTER TABLE "owner_invites" ENABLE ROW LEVEL SECURITY;
    CREATE INDEX "idx_owner_invites_org" ON "owner_invites"("org_id");
    CREATE INDEX "idx_owner_invites_listing" ON "owner_invites"("listing_id");
    CREATE INDEX "idx_owner_invites_sender" ON "owner_invites"("estate_manager_id");
    CREATE INDEX "idx_owner_invites_email" ON "owner_invites"("email");
    CREATE INDEX "idx_owner_invites_status" ON "owner_invites"("status");
  END IF;
END $$;
