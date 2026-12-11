-- Shortlet finance records are kept separate from generic transactions so
-- approval, evidence and reconciliation can be audited independently.

CREATE TABLE "shortlet_owner_settlements" (
    "id" TEXT NOT NULL,
    "organisation_id" TEXT,
    "listing_id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "created_by_id" TEXT NOT NULL,
    "paid_by_id" TEXT,
    "reconciled_by_id" TEXT,
    "period_start" TIMESTAMP(3) NOT NULL,
    "period_end" TIMESTAMP(3) NOT NULL,
    "gross_revenue" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "approved_expenses" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "commission_amount" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "deposit_deductions" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "net_owner_payable" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'NGN',
    "status" VARCHAR(20) NOT NULL DEFAULT 'draft',
    "reconciliation_status" VARCHAR(20) NOT NULL DEFAULT 'unreconciled',
    "calculation_snapshot" JSONB,
    "paid_at" TIMESTAMP(3),
    "reconciled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "shortlet_owner_settlements_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "shortlet_expenses" (
    "id" TEXT NOT NULL,
    "organisation_id" TEXT,
    "listing_id" TEXT NOT NULL,
    "property_id" TEXT,
    "unit_id" TEXT,
    "booking_id" TEXT,
    "settlement_id" TEXT,
    "category" VARCHAR(60) NOT NULL,
    "description" TEXT NOT NULL,
    "amount" DECIMAL(15,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'NGN',
    "incurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "evidence" JSONB,
    "notes" TEXT,
    "status" VARCHAR(20) NOT NULL DEFAULT 'submitted',
    "approval_status" VARCHAR(20) NOT NULL DEFAULT 'pending',
    "reconciliation_status" VARCHAR(20) NOT NULL DEFAULT 'unreconciled',
    "submitted_by_id" TEXT NOT NULL,
    "approved_by_id" TEXT,
    "approved_at" TIMESTAMP(3),
    "reconciled_by_id" TEXT,
    "reconciled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "shortlet_expenses_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "shortlet_security_deposits" (
    "id" TEXT NOT NULL,
    "booking_id" TEXT NOT NULL,
    "listing_id" TEXT NOT NULL,
    "property_id" TEXT,
    "unit_id" TEXT,
    "guest_id" TEXT NOT NULL,
    "transaction_id" TEXT,
    "settlement_id" TEXT,
    "amount" DECIMAL(15,2) NOT NULL,
    "released_amount" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "deduction_amount" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'NGN',
    "status" VARCHAR(24) NOT NULL DEFAULT 'pending',
    "deduction_reason" TEXT,
    "evidence" JSONB,
    "reconciliation_status" VARCHAR(20) NOT NULL DEFAULT 'unreconciled',
    "received_at" TIMESTAMP(3),
    "held_at" TIMESTAMP(3),
    "released_at" TIMESTAMP(3),
    "reviewed_by_id" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "shortlet_security_deposits_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "shortlet_commission_rules" (
    "id" TEXT NOT NULL,
    "organisation_id" TEXT,
    "listing_id" TEXT,
    "owner_id" TEXT,
    "created_by_id" TEXT NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "basis" VARCHAR(30) NOT NULL DEFAULT 'gross_revenue',
    "commission_type" VARCHAR(20) NOT NULL DEFAULT 'percentage',
    "rate" DECIMAL(12,4) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'NGN',
    "effective_from" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effective_to" TIMESTAMP(3),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "shortlet_commission_rules_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "uq_shortlet_settlement_period" ON "shortlet_owner_settlements"("listing_id", "period_start", "period_end");
CREATE INDEX "idx_shortlet_settlements_owner_status" ON "shortlet_owner_settlements"("owner_id", "status");
CREATE INDEX "idx_shortlet_settlements_org" ON "shortlet_owner_settlements"("organisation_id");

CREATE INDEX "idx_shortlet_expenses_listing_date" ON "shortlet_expenses"("listing_id", "incurred_at");
CREATE INDEX "idx_shortlet_expenses_org" ON "shortlet_expenses"("organisation_id");
CREATE INDEX "idx_shortlet_expenses_unit" ON "shortlet_expenses"("unit_id");
CREATE INDEX "idx_shortlet_expenses_booking" ON "shortlet_expenses"("booking_id");
CREATE INDEX "idx_shortlet_expenses_review" ON "shortlet_expenses"("approval_status", "reconciliation_status");

CREATE UNIQUE INDEX "shortlet_security_deposits_booking_id_key" ON "shortlet_security_deposits"("booking_id");
CREATE UNIQUE INDEX "shortlet_security_deposits_transaction_id_key" ON "shortlet_security_deposits"("transaction_id");
CREATE INDEX "idx_shortlet_deposits_listing_status" ON "shortlet_security_deposits"("listing_id", "status");
CREATE INDEX "idx_shortlet_deposits_guest" ON "shortlet_security_deposits"("guest_id");
CREATE INDEX "idx_shortlet_deposits_settlement" ON "shortlet_security_deposits"("settlement_id");

CREATE INDEX "idx_shortlet_commission_rules_listing" ON "shortlet_commission_rules"("listing_id", "is_active", "effective_from");
CREATE INDEX "idx_shortlet_commission_rules_org" ON "shortlet_commission_rules"("organisation_id", "is_active");

ALTER TABLE "shortlet_owner_settlements" ADD CONSTRAINT "shortlet_owner_settlements_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "shortlet_owner_settlements" ADD CONSTRAINT "shortlet_owner_settlements_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "shortlet_owner_settlements" ADD CONSTRAINT "shortlet_owner_settlements_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "shortlet_owner_settlements" ADD CONSTRAINT "shortlet_owner_settlements_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "shortlet_owner_settlements" ADD CONSTRAINT "shortlet_owner_settlements_paid_by_id_fkey" FOREIGN KEY ("paid_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "shortlet_owner_settlements" ADD CONSTRAINT "shortlet_owner_settlements_reconciled_by_id_fkey" FOREIGN KEY ("reconciled_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "shortlet_expenses" ADD CONSTRAINT "shortlet_expenses_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "shortlet_expenses" ADD CONSTRAINT "shortlet_expenses_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "shortlet_expenses" ADD CONSTRAINT "shortlet_expenses_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "shortlet_expenses" ADD CONSTRAINT "shortlet_expenses_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "shortlet_expenses" ADD CONSTRAINT "shortlet_expenses_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "shortlet_expenses" ADD CONSTRAINT "shortlet_expenses_settlement_id_fkey" FOREIGN KEY ("settlement_id") REFERENCES "shortlet_owner_settlements"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "shortlet_expenses" ADD CONSTRAINT "shortlet_expenses_submitted_by_id_fkey" FOREIGN KEY ("submitted_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "shortlet_expenses" ADD CONSTRAINT "shortlet_expenses_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "shortlet_expenses" ADD CONSTRAINT "shortlet_expenses_reconciled_by_id_fkey" FOREIGN KEY ("reconciled_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "shortlet_security_deposits" ADD CONSTRAINT "shortlet_security_deposits_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "shortlet_security_deposits" ADD CONSTRAINT "shortlet_security_deposits_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "shortlet_security_deposits" ADD CONSTRAINT "shortlet_security_deposits_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "shortlet_security_deposits" ADD CONSTRAINT "shortlet_security_deposits_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "shortlet_security_deposits" ADD CONSTRAINT "shortlet_security_deposits_guest_id_fkey" FOREIGN KEY ("guest_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "shortlet_security_deposits" ADD CONSTRAINT "shortlet_security_deposits_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "shortlet_security_deposits" ADD CONSTRAINT "shortlet_security_deposits_settlement_id_fkey" FOREIGN KEY ("settlement_id") REFERENCES "shortlet_owner_settlements"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "shortlet_security_deposits" ADD CONSTRAINT "shortlet_security_deposits_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "shortlet_commission_rules" ADD CONSTRAINT "shortlet_commission_rules_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "shortlet_commission_rules" ADD CONSTRAINT "shortlet_commission_rules_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "shortlet_commission_rules" ADD CONSTRAINT "shortlet_commission_rules_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "shortlet_commission_rules" ADD CONSTRAINT "shortlet_commission_rules_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
