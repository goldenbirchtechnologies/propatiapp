CREATE TYPE "ElectricityProviderStatus" AS ENUM ('disconnected', 'connected', 'paused');
CREATE TYPE "ElectricityCapabilityKind" AS ENUM ('meter_verification', 'prepaid_vending', 'postpaid_bill_payment', 'remaining_balance', 'consumption_readings', 'historical_readings', 'meter_status', 'connectivity', 'low_credit_events', 'webhooks', 'transaction_verification', 'token_retrieval');
CREATE TYPE "ElectricityMeterType" AS ENUM ('prepaid', 'postpaid', 'unknown');
CREATE TYPE "ElectricityVerificationStatus" AS ENUM ('pending', 'verified', 'failed', 'unavailable');
CREATE TYPE "ElectricityRegistrationStatus" AS ENUM ('pending', 'active', 'inactive', 'rejected');
CREATE TYPE "ElectricityMonitoringStatus" AS ENUM ('unavailable', 'pending', 'active', 'paused', 'failed');
CREATE TYPE "ElectricityConnectivityStatus" AS ENUM ('unknown', 'online', 'offline', 'delayed');
CREATE TYPE "ElectricityAssignmentKind" AS ENUM ('unit', 'shared', 'common_area', 'property', 'booking');
CREATE TYPE "ElectricityReadingQuality" AS ENUM ('live', 'recently_updated', 'historical', 'delayed', 'estimated', 'manually_entered');
CREATE TYPE "ElectricityPaymentStatus" AS ENUM ('created', 'awaiting_payment', 'paid', 'failed', 'reversed', 'refunded');
CREATE TYPE "ElectricityVendingStatus" AS ENUM ('not_initiated', 'pending', 'processing', 'successful', 'failed', 'unknown', 'reconciliation_required');
CREATE TYPE "ElectricityTokenDeliveryStatus" AS ENUM ('not_available', 'pending', 'delivered', 'retrieval_required');
CREATE TYPE "ElectricityMeterRequestStatus" AS ENUM ('pending', 'approved', 'rejected', 'completed');

CREATE TABLE "electricity_providers" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "status" "ElectricityProviderStatus" NOT NULL DEFAULT 'disconnected',
  "environment" TEXT NOT NULL DEFAULT 'unconfigured',
  "credential_env_ref" TEXT,
  "integration_notes" TEXT,
  "last_healthcheck_at" TIMESTAMP(3),
  "last_successful_call_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "electricity_providers_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "electricity_provider_capabilities" (
  "id" TEXT NOT NULL,
  "provider_id" TEXT NOT NULL,
  "capability" "ElectricityCapabilityKind" NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "confirmed_at" TIMESTAMP(3),
  "notes" TEXT,
  CONSTRAINT "electricity_provider_capabilities_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "electricity_meters" (
  "id" TEXT NOT NULL,
  "meter_number" TEXT NOT NULL,
  "serial_number" TEXT,
  "brand" TEXT,
  "model" TEXT,
  "meter_type" "ElectricityMeterType" NOT NULL DEFAULT 'unknown',
  "disco" TEXT,
  "distribution_region" TEXT,
  "assignment_kind" "ElectricityAssignmentKind" NOT NULL DEFAULT 'unit',
  "purpose" TEXT,
  "is_shared" BOOLEAN NOT NULL DEFAULT false,
  "registration_status" "ElectricityRegistrationStatus" NOT NULL DEFAULT 'pending',
  "verification_status" "ElectricityVerificationStatus" NOT NULL DEFAULT 'pending',
  "monitoring_status" "ElectricityMonitoringStatus" NOT NULL DEFAULT 'unavailable',
  "connectivity_status" "ElectricityConnectivityStatus" NOT NULL DEFAULT 'unknown',
  "installation_date" TIMESTAMP(3),
  "last_successful_reading" TIMESTAMP(3),
  "last_communication_at" TIMESTAMP(3),
  "registered_at" TIMESTAMP(3),
  "registered_by_id" TEXT NOT NULL,
  "updated_by_id" TEXT,
  "property_id" TEXT,
  "listing_id" TEXT,
  "building_id" TEXT,
  "unit_id" TEXT,
  "vending_provider_id" TEXT,
  "monitoring_provider_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "electricity_meters_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "electricity_meter_assignments" (
  "id" TEXT NOT NULL,
  "meter_id" TEXT NOT NULL,
  "property_id" TEXT,
  "listing_id" TEXT,
  "building_id" TEXT,
  "unit_id" TEXT,
  "booking_id" TEXT,
  "occupant_id" TEXT,
  "assignment_kind" "ElectricityAssignmentKind" NOT NULL,
  "starts_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "ends_at" TIMESTAMP(3),
  "reason" TEXT,
  "verification_status" "ElectricityVerificationStatus" NOT NULL DEFAULT 'pending',
  "opening_reading" DECIMAL(14,3),
  "opening_reading_source" TEXT,
  "opening_reading_at" TIMESTAMP(3),
  "closing_reading" DECIMAL(14,3),
  "closing_reading_source" TEXT,
  "closing_reading_at" TIMESTAMP(3),
  "assigned_by_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "electricity_meter_assignments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "electricity_meter_verifications" (
  "id" TEXT NOT NULL,
  "meter_id" TEXT NOT NULL,
  "provider_id" TEXT,
  "requested_by_id" TEXT NOT NULL,
  "status" "ElectricityVerificationStatus" NOT NULL,
  "provider_reference" TEXT,
  "disco" TEXT,
  "verified_meter_type" "ElectricityMeterType",
  "tariff_code" TEXT,
  "verified_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "electricity_meter_verifications_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "electricity_meter_readings" (
  "id" TEXT NOT NULL,
  "meter_id" TEXT NOT NULL,
  "provider_id" TEXT,
  "value" DECIMAL(14,3) NOT NULL,
  "unit" TEXT NOT NULL DEFAULT 'kWh',
  "reading_type" TEXT NOT NULL,
  "quality" "ElectricityReadingQuality" NOT NULL,
  "source" TEXT NOT NULL,
  "provider_reference" TEXT,
  "reading_at" TIMESTAMP(3) NOT NULL,
  "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "manually_entered_by_id" TEXT,
  "note" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "electricity_meter_readings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "electricity_transactions" (
  "id" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "idempotency_key" TEXT,
  "meter_id" TEXT NOT NULL,
  "purchaser_id" TEXT NOT NULL,
  "provider_id" TEXT,
  "amount" DECIMAL(12,2) NOT NULL,
  "fees" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "currency" TEXT NOT NULL DEFAULT 'NGN',
  "units_purchased" DECIMAL(14,3),
  "payment_status" "ElectricityPaymentStatus" NOT NULL DEFAULT 'created',
  "vending_status" "ElectricityVendingStatus" NOT NULL DEFAULT 'not_initiated',
  "token_delivery_status" "ElectricityTokenDeliveryStatus" NOT NULL DEFAULT 'not_available',
  "payment_reference" TEXT,
  "provider_reference" TEXT,
  "token_ciphertext" TEXT,
  "initiated_at" TIMESTAMP(3),
  "paid_at" TIMESTAMP(3),
  "vended_at" TIMESTAMP(3),
  "delivered_at" TIMESTAMP(3),
  "reconciled_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "electricity_transactions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "electricity_alerts" (
  "id" TEXT NOT NULL,
  "meter_id" TEXT NOT NULL,
  "recipient_id" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "threshold" DECIMAL(14,3),
  "message" TEXT,
  "source_ref" TEXT,
  "triggered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolved_at" TIMESTAMP(3),
  CONSTRAINT "electricity_alerts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "electricity_meter_requests" (
  "id" TEXT NOT NULL,
  "requested_by_id" TEXT NOT NULL,
  "unit_id" TEXT,
  "meter_id" TEXT,
  "meter_number" TEXT NOT NULL,
  "disco" TEXT,
  "reason" TEXT,
  "status" "ElectricityMeterRequestStatus" NOT NULL DEFAULT 'pending',
  "reviewed_by_id" TEXT,
  "reviewed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "electricity_meter_requests_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "electricity_tariffs" (
  "id" TEXT NOT NULL,
  "provider_id" TEXT NOT NULL,
  "disco" TEXT NOT NULL,
  "category" TEXT,
  "code" TEXT,
  "rate" DECIMAL(12,4),
  "currency" TEXT NOT NULL DEFAULT 'NGN',
  "effective_from" TIMESTAMP(3),
  "verified_at" TIMESTAMP(3),
  "provider_reference" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "electricity_tariffs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "electricity_booking_arrangements" (
  "id" TEXT NOT NULL,
  "booking_id" TEXT NOT NULL,
  "listing_id" TEXT NOT NULL,
  "meter_id" TEXT,
  "policy" TEXT NOT NULL,
  "allowance_kwh" DECIMAL(14,3),
  "allowance_amount" DECIMAL(12,2),
  "guest_access" BOOLEAN NOT NULL DEFAULT false,
  "instructions" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "electricity_booking_arrangements_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "electricity_audit_logs" (
  "id" TEXT NOT NULL,
  "actor_id" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "target_type" TEXT NOT NULL,
  "target_id" TEXT NOT NULL,
  "details" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "electricity_audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "electricity_providers_code_key" ON "electricity_providers"("code");
CREATE UNIQUE INDEX "uq_electricity_provider_capability" ON "electricity_provider_capabilities"("provider_id", "capability");
CREATE INDEX "idx_electricity_providers_status" ON "electricity_providers"("status");
CREATE INDEX "idx_electricity_capabilities_enabled" ON "electricity_provider_capabilities"("capability", "enabled");
CREATE UNIQUE INDEX "uq_electricity_meter_disco_number" ON "electricity_meters"("meter_number", "disco");
CREATE UNIQUE INDEX "uq_electricity_meter_number_without_disco" ON "electricity_meters"("meter_number") WHERE "disco" IS NULL;
CREATE INDEX "idx_electricity_meters_property_status" ON "electricity_meters"("property_id", "registration_status");
CREATE INDEX "idx_electricity_meters_listing_status" ON "electricity_meters"("listing_id", "registration_status");
CREATE INDEX "idx_electricity_meters_building_unit" ON "electricity_meters"("building_id", "unit_id");
CREATE INDEX "idx_electricity_meters_unit_status" ON "electricity_meters"("unit_id", "registration_status");
CREATE INDEX "idx_electricity_meters_serial" ON "electricity_meters"("serial_number");
CREATE INDEX "idx_electricity_meters_monitoring" ON "electricity_meters"("monitoring_status", "connectivity_status");
CREATE INDEX "idx_electricity_assignments_meter_history" ON "electricity_meter_assignments"("meter_id", "starts_at");
CREATE INDEX "idx_electricity_assignments_occupant" ON "electricity_meter_assignments"("occupant_id", "ends_at");
CREATE INDEX "idx_electricity_assignments_unit" ON "electricity_meter_assignments"("unit_id", "ends_at");
CREATE INDEX "idx_electricity_assignments_booking" ON "electricity_meter_assignments"("booking_id", "ends_at");
CREATE UNIQUE INDEX "uq_electricity_meter_active_assignment" ON "electricity_meter_assignments"("meter_id") WHERE "ends_at" IS NULL;
CREATE INDEX "idx_electricity_verifications_meter" ON "electricity_meter_verifications"("meter_id", "created_at");
CREATE INDEX "idx_electricity_readings_meter_time" ON "electricity_meter_readings"("meter_id", "reading_at");
CREATE INDEX "idx_electricity_readings_provider_ref" ON "electricity_meter_readings"("provider_id", "provider_reference");
CREATE UNIQUE INDEX "electricity_transactions_reference_key" ON "electricity_transactions"("reference");
CREATE UNIQUE INDEX "electricity_transactions_idempotency_key_key" ON "electricity_transactions"("idempotency_key");
CREATE INDEX "idx_electricity_transactions_meter" ON "electricity_transactions"("meter_id", "created_at");
CREATE INDEX "idx_electricity_transactions_purchaser" ON "electricity_transactions"("purchaser_id", "created_at");
CREATE INDEX "idx_electricity_transactions_reconcile" ON "electricity_transactions"("payment_status", "vending_status");
CREATE INDEX "idx_electricity_alerts_recipient" ON "electricity_alerts"("recipient_id", "resolved_at", "triggered_at");
CREATE INDEX "idx_electricity_alerts_meter_type" ON "electricity_alerts"("meter_id", "type", "resolved_at");
CREATE INDEX "idx_electricity_meter_requests_user" ON "electricity_meter_requests"("requested_by_id", "status");
CREATE INDEX "idx_electricity_meter_requests_unit" ON "electricity_meter_requests"("unit_id", "status");
CREATE INDEX "idx_electricity_tariffs_disco" ON "electricity_tariffs"("disco", "code", "effective_from");
CREATE UNIQUE INDEX "electricity_booking_arrangements_booking_id_key" ON "electricity_booking_arrangements"("booking_id");
CREATE INDEX "idx_electricity_booking_arrangements_listing" ON "electricity_booking_arrangements"("listing_id");
CREATE INDEX "idx_electricity_audit_target" ON "electricity_audit_logs"("target_type", "target_id", "created_at");
CREATE INDEX "idx_electricity_audit_actor" ON "electricity_audit_logs"("actor_id", "created_at");

ALTER TABLE "electricity_provider_capabilities" ADD CONSTRAINT "electricity_provider_capabilities_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "electricity_providers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "electricity_meters" ADD CONSTRAINT "electricity_meters_registered_by_id_fkey" FOREIGN KEY ("registered_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "electricity_meters" ADD CONSTRAINT "electricity_meters_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "electricity_meters" ADD CONSTRAINT "electricity_meters_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "electricity_meters" ADD CONSTRAINT "electricity_meters_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "electricity_meters" ADD CONSTRAINT "electricity_meters_building_id_fkey" FOREIGN KEY ("building_id") REFERENCES "buildings"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "electricity_meters" ADD CONSTRAINT "electricity_meters_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "electricity_meters" ADD CONSTRAINT "electricity_meters_vending_provider_id_fkey" FOREIGN KEY ("vending_provider_id") REFERENCES "electricity_providers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "electricity_meters" ADD CONSTRAINT "electricity_meters_monitoring_provider_id_fkey" FOREIGN KEY ("monitoring_provider_id") REFERENCES "electricity_providers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "electricity_meter_assignments" ADD CONSTRAINT "electricity_meter_assignments_meter_id_fkey" FOREIGN KEY ("meter_id") REFERENCES "electricity_meters"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "electricity_meter_assignments" ADD CONSTRAINT "electricity_meter_assignments_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "electricity_meter_assignments" ADD CONSTRAINT "electricity_meter_assignments_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "electricity_meter_assignments" ADD CONSTRAINT "electricity_meter_assignments_building_id_fkey" FOREIGN KEY ("building_id") REFERENCES "buildings"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "electricity_meter_assignments" ADD CONSTRAINT "electricity_meter_assignments_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "electricity_meter_assignments" ADD CONSTRAINT "electricity_meter_assignments_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "electricity_meter_assignments" ADD CONSTRAINT "electricity_meter_assignments_occupant_id_fkey" FOREIGN KEY ("occupant_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "electricity_meter_assignments" ADD CONSTRAINT "electricity_meter_assignments_assigned_by_id_fkey" FOREIGN KEY ("assigned_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "electricity_meter_verifications" ADD CONSTRAINT "electricity_meter_verifications_meter_id_fkey" FOREIGN KEY ("meter_id") REFERENCES "electricity_meters"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "electricity_meter_verifications" ADD CONSTRAINT "electricity_meter_verifications_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "electricity_providers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "electricity_meter_readings" ADD CONSTRAINT "electricity_meter_readings_meter_id_fkey" FOREIGN KEY ("meter_id") REFERENCES "electricity_meters"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "electricity_meter_readings" ADD CONSTRAINT "electricity_meter_readings_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "electricity_providers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "electricity_meter_readings" ADD CONSTRAINT "electricity_meter_readings_manually_entered_by_id_fkey" FOREIGN KEY ("manually_entered_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "electricity_transactions" ADD CONSTRAINT "electricity_transactions_meter_id_fkey" FOREIGN KEY ("meter_id") REFERENCES "electricity_meters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "electricity_transactions" ADD CONSTRAINT "electricity_transactions_purchaser_id_fkey" FOREIGN KEY ("purchaser_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "electricity_transactions" ADD CONSTRAINT "electricity_transactions_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "electricity_providers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "electricity_alerts" ADD CONSTRAINT "electricity_alerts_meter_id_fkey" FOREIGN KEY ("meter_id") REFERENCES "electricity_meters"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "electricity_alerts" ADD CONSTRAINT "electricity_alerts_recipient_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "electricity_meter_requests" ADD CONSTRAINT "electricity_meter_requests_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "electricity_meter_requests" ADD CONSTRAINT "electricity_meter_requests_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "electricity_meter_requests" ADD CONSTRAINT "electricity_meter_requests_meter_id_fkey" FOREIGN KEY ("meter_id") REFERENCES "electricity_meters"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "electricity_tariffs" ADD CONSTRAINT "electricity_tariffs_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "electricity_providers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "electricity_booking_arrangements" ADD CONSTRAINT "electricity_booking_arrangements_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "electricity_booking_arrangements" ADD CONSTRAINT "electricity_booking_arrangements_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "electricity_booking_arrangements" ADD CONSTRAINT "electricity_booking_arrangements_meter_id_fkey" FOREIGN KEY ("meter_id") REFERENCES "electricity_meters"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "electricity_audit_logs" ADD CONSTRAINT "electricity_audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
