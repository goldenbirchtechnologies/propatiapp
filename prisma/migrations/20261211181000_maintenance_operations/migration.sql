-- CreateEnum
CREATE TYPE "MaintenanceWorkOrderStatus" AS ENUM ('draft', 'awaiting_approval', 'approved', 'assigned', 'scheduled', 'in_progress', 'on_hold', 'completed', 'cancelled');

-- CreateEnum
CREATE TYPE "MaintenanceApprovalStatus" AS ENUM ('not_required', 'pending', 'approved', 'rejected');

-- CreateEnum
CREATE TYPE "MaintenanceQuoteStatus" AS ENUM ('pending', 'accepted', 'rejected');

-- CreateEnum
CREATE TYPE "MaintenanceFrequency" AS ENUM ('monthly', 'quarterly', 'half_yearly', 'yearly', 'custom');

-- AlterTable
ALTER TABLE "organisations" ADD COLUMN     "maintenance_approval_threshold" DECIMAL(12,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "maintenance_tickets" ADD COLUMN     "scheduled_appointment_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "building_inspections" ADD COLUMN     "checklist" JSONB,
ADD COLUMN     "findings" JSONB,
ADD COLUMN     "follow_up_at" TIMESTAMP(3),
ADD COLUMN     "maintenance_ticket_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "photos" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "maintenance_contractors" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "business_name" TEXT NOT NULL,
    "contact_name" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "service_categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "service_areas" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "availability" TEXT,
    "certifications" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "insurance_expires_at" TIMESTAMP(3),
    "verified_at" TIMESTAMP(3),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "created_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "maintenance_contractors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_work_orders" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "ticket_id" TEXT NOT NULL,
    "schedule_id" TEXT,
    "contractor_id" TEXT,
    "assigned_staff_id" TEXT,
    "created_by_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "scope_of_work" TEXT NOT NULL,
    "materials" TEXT,
    "labour_requirements" TEXT,
    "status" "MaintenanceWorkOrderStatus" NOT NULL DEFAULT 'draft',
    "approval_status" "MaintenanceApprovalStatus" NOT NULL DEFAULT 'not_required',
    "approval_reason" TEXT,
    "approval_requested_at" TIMESTAMP(3),
    "approved_at" TIMESTAMP(3),
    "approved_by_id" TEXT,
    "emergency_authorised_at" TIMESTAMP(3),
    "emergency_authorised_by_id" TEXT,
    "scheduled_at" TIMESTAMP(3),
    "expected_duration_minutes" INTEGER,
    "access_instructions" TEXT,
    "estimated_cost" DECIMAL(12,2),
    "approved_budget" DECIMAL(12,2),
    "actual_labour_cost" DECIMAL(12,2),
    "material_cost" DECIMAL(12,2),
    "additional_costs" DECIMAL(12,2),
    "final_cost" DECIMAL(12,2),
    "invoice_reference" TEXT,
    "completion_report" TEXT,
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "maintenance_work_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_schedules" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "listing_id" TEXT NOT NULL,
    "location" TEXT NOT NULL DEFAULT 'Property',
    "asset_name" TEXT NOT NULL,
    "category" "MaintenanceCategory" NOT NULL,
    "task" TEXT NOT NULL,
    "frequency" "MaintenanceFrequency" NOT NULL,
    "interval_months" INTEGER NOT NULL DEFAULT 1,
    "last_serviced_at" TIMESTAMP(3),
    "last_generated_at" TIMESTAMP(3),
    "next_due_at" TIMESTAMP(3) NOT NULL,
    "estimated_budget" DECIMAL(12,2),
    "contractor_id" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "maintenance_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_work_order_quotes" (
    "id" TEXT NOT NULL,
    "work_order_id" TEXT NOT NULL,
    "contractor_id" TEXT,
    "contractor_name" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "labour_breakdown" DECIMAL(12,2),
    "materials_breakdown" DECIMAL(12,2),
    "additional_costs" DECIMAL(12,2),
    "valid_until" TIMESTAMP(3),
    "status" "MaintenanceQuoteStatus" NOT NULL DEFAULT 'pending',
    "decision_note" TEXT,
    "submitted_by_id" TEXT,
    "decided_by_id" TEXT,
    "decided_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "maintenance_work_order_quotes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_work_order_activities" (
    "id" TEXT NOT NULL,
    "work_order_id" TEXT NOT NULL,
    "actor_id" TEXT,
    "kind" TEXT NOT NULL,
    "message" TEXT,
    "from_status" "MaintenanceWorkOrderStatus",
    "to_status" "MaintenanceWorkOrderStatus",
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "maintenance_work_order_activities_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_maintenance_contractors_org_active_verified" ON "maintenance_contractors"("org_id", "active", "verified_at");

-- CreateIndex
CREATE INDEX "idx_maintenance_contractors_org_name" ON "maintenance_contractors"("org_id", "business_name");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_work_orders_reference_key" ON "maintenance_work_orders"("reference");

-- CreateIndex
CREATE INDEX "idx_maintenance_work_orders_org_status_created" ON "maintenance_work_orders"("org_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "idx_maintenance_work_orders_ticket_status" ON "maintenance_work_orders"("ticket_id", "status");

-- CreateIndex
CREATE INDEX "idx_maintenance_work_orders_contractor_status" ON "maintenance_work_orders"("contractor_id", "status");

-- CreateIndex
CREATE INDEX "idx_maintenance_work_orders_schedule_status" ON "maintenance_work_orders"("scheduled_at", "status");

-- CreateIndex
CREATE INDEX "idx_maintenance_work_orders_maintenance_schedule" ON "maintenance_work_orders"("schedule_id", "status");

-- CreateIndex
CREATE INDEX "idx_maintenance_schedules_org_due" ON "maintenance_schedules"("org_id", "active", "next_due_at");

-- CreateIndex
CREATE INDEX "idx_maintenance_schedules_listing_due" ON "maintenance_schedules"("listing_id", "next_due_at");

-- CreateIndex
CREATE INDEX "idx_maintenance_quotes_work_order_status_amount" ON "maintenance_work_order_quotes"("work_order_id", "status", "amount");

-- CreateIndex
CREATE INDEX "idx_maintenance_quotes_contractor_created" ON "maintenance_work_order_quotes"("contractor_id", "created_at");

-- CreateIndex
CREATE INDEX "idx_maintenance_work_order_activity_order_date" ON "maintenance_work_order_activities"("work_order_id", "created_at");

-- AddForeignKey
ALTER TABLE "maintenance_contractors" ADD CONSTRAINT "maintenance_contractors_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_work_orders" ADD CONSTRAINT "maintenance_work_orders_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_work_orders" ADD CONSTRAINT "maintenance_work_orders_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "maintenance_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_work_orders" ADD CONSTRAINT "maintenance_work_orders_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "maintenance_schedules"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_work_orders" ADD CONSTRAINT "maintenance_work_orders_contractor_id_fkey" FOREIGN KEY ("contractor_id") REFERENCES "maintenance_contractors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_schedules" ADD CONSTRAINT "maintenance_schedules_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_schedules" ADD CONSTRAINT "maintenance_schedules_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_schedules" ADD CONSTRAINT "maintenance_schedules_contractor_id_fkey" FOREIGN KEY ("contractor_id") REFERENCES "maintenance_contractors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_work_order_quotes" ADD CONSTRAINT "maintenance_work_order_quotes_work_order_id_fkey" FOREIGN KEY ("work_order_id") REFERENCES "maintenance_work_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_work_order_quotes" ADD CONSTRAINT "maintenance_work_order_quotes_contractor_id_fkey" FOREIGN KEY ("contractor_id") REFERENCES "maintenance_contractors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_work_order_activities" ADD CONSTRAINT "maintenance_work_order_activities_work_order_id_fkey" FOREIGN KEY ("work_order_id") REFERENCES "maintenance_work_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
