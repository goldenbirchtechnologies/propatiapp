ALTER TABLE "users"
  ADD COLUMN "display_name" TEXT,
  ADD COLUMN "preferred_language" TEXT NOT NULL DEFAULT 'en',
  ADD COLUMN "time_zone" TEXT NOT NULL DEFAULT 'Africa/Lagos';

ALTER TABLE "organisations"
  ADD COLUMN "business_phone" TEXT,
  ADD COLUMN "state" TEXT,
  ADD COLUMN "lga" TEXT,
  ADD COLUMN "website" TEXT,
  ADD COLUMN "description" TEXT,
  ADD COLUMN "logo_url" TEXT,
  ADD COLUMN "logo_public_id" TEXT;
