ALTER TABLE "unit_images"
  ADD COLUMN "caption" TEXT,
  ADD COLUMN "category" TEXT NOT NULL DEFAULT 'other',
  ADD COLUMN "publish_approved" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "building_documents" ADD COLUMN "unit_id" TEXT;
ALTER TABLE "building_documents" ADD COLUMN "access_level" TEXT NOT NULL DEFAULT 'org_view';
ALTER TABLE "building_inspections" ADD COLUMN "unit_id" TEXT;
ALTER TABLE "building_inspections" ADD COLUMN "inspection_type" TEXT NOT NULL DEFAULT 'routine';
ALTER TABLE "building_inspections" ADD COLUMN "condition_rating" TEXT;
CREATE INDEX "idx_building_documents_unit" ON "building_documents"("unit_id");
CREATE INDEX "idx_building_inspections_unit_date" ON "building_inspections"("unit_id", "scheduled_for");
ALTER TABLE "building_documents" ADD CONSTRAINT "building_documents_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "building_inspections" ADD CONSTRAINT "building_inspections_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "unit_inventory_items" (
  "id" TEXT NOT NULL,
  "unit_id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'other',
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "condition" TEXT NOT NULL DEFAULT 'not_assessed',
  "serial_number" TEXT,
  "acquired_at" TIMESTAMP(3),
  "replacement_notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "unit_inventory_items_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "idx_unit_inventory_unit_category" ON "unit_inventory_items"("unit_id", "category");
ALTER TABLE "unit_inventory_items" ADD CONSTRAINT "unit_inventory_items_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Unit inventory is accessed through authenticated server routes, not the Data API.
ALTER TABLE public.unit_inventory_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.unit_inventory_items FROM anon, authenticated;
