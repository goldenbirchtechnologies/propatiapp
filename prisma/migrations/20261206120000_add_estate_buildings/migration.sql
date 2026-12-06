-- Estate manager property hierarchy: Estate/listing -> Building -> Unit.
-- Existing listings, units, tenancies and payments remain intact.

CREATE TABLE "buildings" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "estate_listing_id" TEXT,
    "name" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'residential',
    "purpose" TEXT NOT NULL DEFAULT 'residential',
    "description" TEXT,
    "cover_image_url" TEXT,
    "gallery" JSONB,
    "country" TEXT NOT NULL DEFAULT 'Nigeria',
    "state" TEXT,
    "lga" TEXT,
    "city" TEXT,
    "street_address" TEXT,
    "house_number" TEXT,
    "landmark" TEXT,
    "postal_code" TEXT,
    "coordinates" JSONB,
    "configuration" TEXT,
    "floors" INTEGER NOT NULL DEFAULT 0,
    "blocks" INTEGER NOT NULL DEFAULT 1,
    "expected_units" INTEGER NOT NULL DEFAULT 0,
    "condition" TEXT NOT NULL DEFAULT 'good',
    "construction_year" INTEGER,
    "parking_capacity" INTEGER NOT NULL DEFAULT 0,
    "facilities" JSONB,
    "shared_amenities" JSONB,
    "utilities" JSONB,
    "security" JSONB,
    "has_elevator" BOOLEAN NOT NULL DEFAULT false,
    "owner_name" TEXT,
    "assigned_manager_id" TEXT,
    "responsible_staff" JSONB,
    "management_start_date" TIMESTAMP(3),
    "management_status" TEXT NOT NULL DEFAULT 'active',
    "operational_status" TEXT NOT NULL DEFAULT 'operational',
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "archived_at" TIMESTAMP(3),
    "idempotency_key" TEXT,
    "created_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "buildings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "building_documents" (
    "id" TEXT NOT NULL,
    "building_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'other',
    "url" TEXT NOT NULL,
    "public_id" TEXT,
    "mime_type" TEXT,
    "size_bytes" BIGINT,
    "uploaded_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "building_documents_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "building_inspections" (
    "id" TEXT NOT NULL,
    "building_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "scheduled_for" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'scheduled',
    "inspector_name" TEXT,
    "notes" TEXT,
    "created_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "building_inspections_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "building_activity" (
    "id" TEXT NOT NULL,
    "building_id" TEXT NOT NULL,
    "actor_id" TEXT,
    "action" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "building_activity_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "property_imports" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "building_id" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'units',
    "file_name" TEXT,
    "status" TEXT NOT NULL DEFAULT 'processing',
    "total_rows" INTEGER NOT NULL DEFAULT 0,
    "created_rows" INTEGER NOT NULL DEFAULT 0,
    "failed_rows" INTEGER NOT NULL DEFAULT 0,
    "errors" JSONB,
    "created_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "property_imports_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "units" ADD COLUMN "building_id" TEXT;
ALTER TABLE "units" ADD COLUMN "floor" INTEGER;

ALTER TABLE "maintenance_tickets" ADD COLUMN "building_id" TEXT;
ALTER TABLE "listings" ADD COLUMN "published_at" TIMESTAMP(3);
ALTER TABLE "listings" ADD COLUMN "expires_at" TIMESTAMP(3);

CREATE UNIQUE INDEX "buildings_reference_key" ON "buildings"("reference");
CREATE UNIQUE INDEX "buildings_idempotency_key_key" ON "buildings"("idempotency_key");
CREATE UNIQUE INDEX "uq_buildings_org_name_city" ON "buildings"("organization_id", "name", "city");
CREATE INDEX "idx_buildings_org" ON "buildings"("organization_id");
CREATE INDEX "idx_buildings_estate" ON "buildings"("estate_listing_id");
CREATE INDEX "idx_buildings_category" ON "buildings"("category");
CREATE INDEX "idx_buildings_status" ON "buildings"("operational_status");

CREATE INDEX "idx_building_documents_building" ON "building_documents"("building_id");
CREATE INDEX "idx_building_inspections_building_date" ON "building_inspections"("building_id", "scheduled_for");
CREATE INDEX "idx_building_activity_building_date" ON "building_activity"("building_id", "created_at");
CREATE INDEX "idx_property_imports_org_date" ON "property_imports"("organization_id", "created_at");

CREATE UNIQUE INDEX "uq_units_building_number" ON "units"("building_id", "unit_number");
CREATE INDEX "idx_units_building" ON "units"("building_id");
CREATE INDEX "idx_maintenance_tickets_building" ON "maintenance_tickets"("building_id");

DROP INDEX IF EXISTS "units_organization_id_building_name_unit_number_key";

ALTER TABLE "buildings"
    ADD CONSTRAINT "buildings_organization_id_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organisations"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "buildings"
    ADD CONSTRAINT "buildings_estate_listing_id_fkey"
    FOREIGN KEY ("estate_listing_id") REFERENCES "listings"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "building_documents"
    ADD CONSTRAINT "building_documents_building_id_fkey"
    FOREIGN KEY ("building_id") REFERENCES "buildings"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "building_inspections"
    ADD CONSTRAINT "building_inspections_building_id_fkey"
    FOREIGN KEY ("building_id") REFERENCES "buildings"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "building_activity"
    ADD CONSTRAINT "building_activity_building_id_fkey"
    FOREIGN KEY ("building_id") REFERENCES "buildings"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "property_imports"
    ADD CONSTRAINT "property_imports_organization_id_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organisations"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "property_imports"
    ADD CONSTRAINT "property_imports_building_id_fkey"
    FOREIGN KEY ("building_id") REFERENCES "buildings"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "units"
    ADD CONSTRAINT "units_building_id_fkey"
    FOREIGN KEY ("building_id") REFERENCES "buildings"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "maintenance_tickets"
    ADD CONSTRAINT "maintenance_tickets_building_id_fkey"
    FOREIGN KEY ("building_id") REFERENCES "buildings"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
