-- AlterTable
ALTER TABLE "maintenance_tickets" ADD COLUMN     "acknowledgement_due_at" TIMESTAMP(3),
ADD COLUMN     "additional_instructions" TEXT,
ADD COLUMN     "affects_others" BOOLEAN,
ADD COLUMN     "arrival_due_at" TIMESTAMP(3),
ADD COLUMN     "assessment_due_at" TIMESTAMP(3),
ADD COLUMN     "dispatch_due_at" TIMESTAMP(3),
ADD COLUMN     "ongoing" BOOLEAN,
ADD COLUMN     "preferred_appointment_at" TIMESTAMP(3),
ADD COLUMN     "reference" TEXT,
ADD COLUMN     "resolution_due_at" TIMESTAMP(3),
ADD COLUMN     "started_at" TIMESTAMP(3),
ADD COLUMN     "subcategory" TEXT,
ADD COLUMN     "submission_key" TEXT,
ADD COLUMN     "unit_id" TEXT,
ADD COLUMN     "visible_damage" BOOLEAN;

-- CreateTable
CREATE TABLE "maintenance_activities" (
    "id" TEXT NOT NULL,
    "ticket_id" TEXT NOT NULL,
    "actor_id" TEXT,
    "kind" TEXT NOT NULL,
    "message" TEXT,
    "from_status" "MaintenanceStatus",
    "to_status" "MaintenanceStatus",
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "maintenance_activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "facility_evidence" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "public_id" TEXT NOT NULL,
    "resource_type" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "ticket_id" TEXT,
    "incident_id" TEXT,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "facility_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "facility_contacts" (
    "id" TEXT NOT NULL,
    "property_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "organisation" TEXT,
    "description" TEXT,
    "phone" TEXT NOT NULL,
    "source_url" TEXT,
    "verified_at" TIMESTAMP(3),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "facility_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "facility_safety_profiles" (
    "id" TEXT NOT NULL,
    "property_id" TEXT NOT NULL,
    "access_instructions" TEXT,
    "fire_escape_routes" TEXT,
    "assembly_point" TEXT,
    "fire_equipment" TEXT,
    "electrical_isolation" TEXT,
    "water_shutoff" TEXT,
    "gas_shutoff" TEXT,
    "map_url" TEXT,
    "map_public_id" TEXT,
    "map_title" TEXT,
    "map_approved_at" TIMESTAMP(3),
    "verified_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "facility_safety_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "facility_service_levels" (
    "id" TEXT NOT NULL,
    "property_id" TEXT NOT NULL,
    "priority" "MaintenancePriority" NOT NULL,
    "qualifying_conditions" TEXT,
    "acknowledgement_minutes" INTEGER,
    "assessment_minutes" INTEGER,
    "dispatch_minutes" INTEGER,
    "arrival_minutes" INTEGER,
    "resolution_minutes" INTEGER,
    "escalation_conditions" TEXT,
    "business_hours" TEXT,
    "coverage" JSONB,
    "exclusions" TEXT,
    "agreement_reference" TEXT,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "facility_service_levels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "facility_documents" (
    "id" TEXT NOT NULL,
    "property_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "reference" TEXT,
    "revision" TEXT,
    "url" TEXT,
    "public_id" TEXT,
    "mime_type" TEXT,
    "effective_at" TIMESTAMP(3),
    "approved_at" TIMESTAMP(3),
    "responsible_organisation" TEXT,
    "issuing_organisation" TEXT,
    "certificate_number" TEXT,
    "scope" TEXT,
    "issued_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "verification_source" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "facility_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "facility_incidents" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "submission_key" TEXT,
    "location_id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "property_id" TEXT,
    "listing_id" TEXT,
    "space_id" TEXT,
    "unit_id" TEXT,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "people_affected" INTEGER,
    "emergency_services_contacted" TEXT,
    "additional_information" TEXT,
    "status" TEXT NOT NULL DEFAULT 'reported',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "facility_incidents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "maintenance_activities_ticket_id_created_at_idx" ON "maintenance_activities"("ticket_id", "created_at");

-- CreateIndex
CREATE INDEX "facility_evidence_owner_id_kind_idx" ON "facility_evidence"("owner_id", "kind");

-- CreateIndex
CREATE INDEX "facility_evidence_ticket_id_idx" ON "facility_evidence"("ticket_id");

-- CreateIndex
CREATE INDEX "facility_evidence_incident_id_idx" ON "facility_evidence"("incident_id");

-- CreateIndex
CREATE INDEX "facility_contacts_property_id_active_verified_at_idx" ON "facility_contacts"("property_id", "active", "verified_at");

-- CreateIndex
CREATE UNIQUE INDEX "facility_safety_profiles_property_id_key" ON "facility_safety_profiles"("property_id");

-- CreateIndex
CREATE UNIQUE INDEX "facility_service_levels_property_id_priority_key" ON "facility_service_levels"("property_id", "priority");

-- CreateIndex
CREATE INDEX "facility_documents_property_id_approved_at_idx" ON "facility_documents"("property_id", "approved_at");

-- CreateIndex
CREATE UNIQUE INDEX "facility_incidents_reference_key" ON "facility_incidents"("reference");
CREATE UNIQUE INDEX "facility_incidents_submission_key_key" ON "facility_incidents"("submission_key");

-- CreateIndex
CREATE INDEX "facility_incidents_tenant_id_created_at_idx" ON "facility_incidents"("tenant_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_tickets_reference_key" ON "maintenance_tickets"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_tickets_submission_key_key" ON "maintenance_tickets"("submission_key");
CREATE INDEX "idx_maintenance_tickets_tenant_created" ON "maintenance_tickets"("tenant_id", "created_at");

-- AddForeignKey
ALTER TABLE "maintenance_activities" ADD CONSTRAINT "maintenance_activities_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "maintenance_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_activities" ADD CONSTRAINT "maintenance_activities_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "facility_evidence" ADD CONSTRAINT "facility_evidence_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "facility_evidence" ADD CONSTRAINT "facility_evidence_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "maintenance_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "facility_evidence" ADD CONSTRAINT "facility_evidence_incident_id_fkey" FOREIGN KEY ("incident_id") REFERENCES "facility_incidents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "facility_contacts" ADD CONSTRAINT "facility_contacts_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "facility_safety_profiles" ADD CONSTRAINT "facility_safety_profiles_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "facility_service_levels" ADD CONSTRAINT "facility_service_levels_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "facility_documents" ADD CONSTRAINT "facility_documents_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "facility_incidents" ADD CONSTRAINT "facility_incidents_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "facility_incidents" ADD CONSTRAINT "facility_incidents_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "maintenance_tickets" ADD CONSTRAINT "maintenance_tickets_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "facility_incidents" ADD CONSTRAINT "facility_incidents_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Prisma uses a server-side database connection. Keep the new records out of
-- Supabase's Data API until explicit tenant-scoped policies are introduced.
ALTER TABLE "maintenance_activities" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "facility_evidence" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "facility_contacts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "facility_safety_profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "facility_service_levels" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "facility_documents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "facility_incidents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "maintenance_tickets" ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE api_role TEXT;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON TABLE maintenance_tickets, maintenance_activities, facility_evidence, facility_contacts, facility_safety_profiles, facility_service_levels, facility_documents, facility_incidents FROM %I', api_role);
    END IF;
  END LOOP;
END $$;
