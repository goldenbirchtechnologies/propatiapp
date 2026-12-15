-- Supply schema objects missing from installations built only from migration history.
-- Keep existing columns, records, grants and foreign keys intact.
BEGIN;

DO $$ BEGIN
  IF to_regtype('"StampDutyInstrument"') IS NULL THEN
    CREATE TYPE "StampDutyInstrument" AS ENUM ('residential_tenancy', 'commercial_lease', 'short_let', 'sale_conveyance');
  END IF;
END $$;

DO $$ BEGIN
  IF to_regtype('"StampDutyBasis"') IS NULL THEN
    CREATE TYPE "StampDutyBasis" AS ENUM ('annual_rent', 'total_term_consideration');
  END IF;
END $$;

DO $$ BEGIN
  IF to_regtype('"RemittingAuthority"') IS NULL THEN
    CREATE TYPE "RemittingAuthority" AS ENUM ('FIRS', 'LIRS', 'SIRS');
  END IF;
END $$;

DO $$ BEGIN
  IF to_regtype('"PayerEntityType"') IS NULL THEN
    CREATE TYPE "PayerEntityType" AS ENUM ('individual', 'corporate');
  END IF;
END $$;

ALTER TABLE "agreements"
  ADD COLUMN IF NOT EXISTS "country_id" TEXT REFERENCES "countries"("code") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD COLUMN IF NOT EXISTS "jurisdiction_id" TEXT REFERENCES "jurisdictions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "invoices"
  ADD COLUMN IF NOT EXISTS "country_id" TEXT REFERENCES "countries"("code") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "organisations"
  ADD COLUMN IF NOT EXISTS "country_id" TEXT REFERENCES "countries"("code") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "paystack_accounts"
  ADD COLUMN IF NOT EXISTS "balance" BIGINT DEFAULT 0;

ALTER TABLE "shortlet_owner_settlements"
  ADD COLUMN IF NOT EXISTS "propertyId" TEXT REFERENCES "properties"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "stamp_duty"
  ADD COLUMN IF NOT EXISTS "authority" "RemittingAuthority",
  ADD COLUMN IF NOT EXISTS "authority_state" TEXT,
  ADD COLUMN IF NOT EXISTS "basis" "StampDutyBasis",
  ADD COLUMN IF NOT EXISTS "instrument" "StampDutyInstrument",
  ADD COLUMN IF NOT EXISTS "lease_term_months" INTEGER,
  ADD COLUMN IF NOT EXISTS "payer_name" TEXT,
  ADD COLUMN IF NOT EXISTS "payer_rc_number" TEXT,
  ADD COLUMN IF NOT EXISTS "payer_type" "PayerEntityType",
  ADD COLUMN IF NOT EXISTS "rate" DECIMAL(8,6),
  ADD COLUMN IF NOT EXISTS "taxable_amount" DECIMAL(15,2);

DO $$ BEGIN
  IF to_regclass('public."country_capabilities"') IS NULL THEN
    CREATE TABLE "country_capabilities" (
        "id" TEXT NOT NULL,
        "country_id" TEXT NOT NULL,
        "feature" TEXT NOT NULL,
        "enabled" BOOLEAN NOT NULL DEFAULT false,
        "available" BOOLEAN NOT NULL DEFAULT false,
        "note" TEXT,
        "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMP(3) NOT NULL,

        CONSTRAINT "country_capabilities_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "country_capabilities_country_id_fkey" FOREIGN KEY ("country_id") REFERENCES "countries"("code") ON DELETE CASCADE ON UPDATE CASCADE
    );
    ALTER TABLE "country_capabilities" ENABLE ROW LEVEL SECURITY;
    CREATE INDEX "idx_country_capabilities_country" ON "country_capabilities"("country_id");
    CREATE UNIQUE INDEX "uq_country_capabilities_country_feature" ON "country_capabilities"("country_id", "feature");
  END IF;
END $$;

DO $$ BEGIN
  IF to_regclass('public."legal_matters"') IS NULL THEN
    CREATE TABLE "legal_matters" (
        "id" TEXT NOT NULL,
        "jurisdiction_id" TEXT NOT NULL,
        "country_id" TEXT NOT NULL,
        "type" TEXT NOT NULL,
        "parties" JSONB,
        "listing_id" TEXT,
        "agreement_id" TEXT,
        "status" JSONB,
        "deadlines" JSONB,
        "actions" JSONB,
        "approvals" JSONB,
        "evidence" JSONB,
        "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMP(3) NOT NULL,

        CONSTRAINT "legal_matters_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "legal_matters_jurisdiction_id_fkey" FOREIGN KEY ("jurisdiction_id") REFERENCES "jurisdictions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
        CONSTRAINT "legal_matters_country_id_fkey" FOREIGN KEY ("country_id") REFERENCES "countries"("code") ON DELETE RESTRICT ON UPDATE CASCADE,
        CONSTRAINT "legal_matters_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE SET NULL ON UPDATE CASCADE,
        CONSTRAINT "legal_matters_agreement_id_fkey" FOREIGN KEY ("agreement_id") REFERENCES "agreements"("id") ON DELETE SET NULL ON UPDATE CASCADE
    );
    ALTER TABLE "legal_matters" ENABLE ROW LEVEL SECURITY;
    CREATE INDEX "idx_legal_matters_jurisdiction" ON "legal_matters"("jurisdiction_id");
    CREATE INDEX "idx_legal_matters_country" ON "legal_matters"("country_id");
    CREATE INDEX "idx_legal_matters_listing" ON "legal_matters"("listing_id");
    CREATE INDEX "idx_legal_matters_agreement" ON "legal_matters"("agreement_id");
  END IF;
END $$;

DO $$ BEGIN
  IF to_regclass('public."jurisdiction_rules"') IS NULL THEN
    CREATE TABLE "jurisdiction_rules" (
        "id" TEXT NOT NULL,
        "jurisdiction_id" TEXT,
        "country_id" TEXT NOT NULL,
        "rule_type" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "description" TEXT,
        "conditions" JSONB NOT NULL DEFAULT '{}',
        "actions" JSONB NOT NULL DEFAULT '{}',
        "priority" INTEGER NOT NULL DEFAULT 0,
        "effective_date" TIMESTAMP(3),
        "expiry_date" TIMESTAMP(3),
        "active" BOOLEAN NOT NULL DEFAULT true,
        "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMP(3) NOT NULL,

        CONSTRAINT "jurisdiction_rules_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "jurisdiction_rules_jurisdiction_id_fkey" FOREIGN KEY ("jurisdiction_id") REFERENCES "jurisdictions"("id") ON DELETE SET NULL ON UPDATE CASCADE,
        CONSTRAINT "jurisdiction_rules_country_id_fkey" FOREIGN KEY ("country_id") REFERENCES "countries"("code") ON DELETE RESTRICT ON UPDATE CASCADE
    );
    ALTER TABLE "jurisdiction_rules" ENABLE ROW LEVEL SECURITY;
    CREATE INDEX "idx_jurisdiction_rules_country" ON "jurisdiction_rules"("country_id");
    CREATE INDEX "idx_jurisdiction_rules_jurisdiction" ON "jurisdiction_rules"("jurisdiction_id");
    CREATE INDEX "idx_jurisdiction_rules_type" ON "jurisdiction_rules"("rule_type");
  END IF;
END $$;

DO $$ BEGIN
  IF to_regclass('public."compliance_events"') IS NULL THEN
    CREATE TABLE "compliance_events" (
        "id" TEXT NOT NULL,
        "legal_matter_id" TEXT NOT NULL,
        "event_type" TEXT NOT NULL,
        "title" TEXT NOT NULL,
        "description" TEXT,
        "deadline" TIMESTAMP(3) NOT NULL,
        "status" TEXT NOT NULL DEFAULT 'pending',
        "assigned_to" TEXT,
        "completed_at" TIMESTAMP(3),
        "completed_by" TEXT,
        "metadata" JSONB DEFAULT '{}',
        "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMP(3) NOT NULL,

        CONSTRAINT "compliance_events_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "compliance_events_legal_matter_id_fkey" FOREIGN KEY ("legal_matter_id") REFERENCES "legal_matters"("id") ON DELETE RESTRICT ON UPDATE CASCADE
    );
    ALTER TABLE "compliance_events" ENABLE ROW LEVEL SECURITY;
    CREATE INDEX "idx_compliance_events_matter" ON "compliance_events"("legal_matter_id");
    CREATE INDEX "idx_compliance_events_status" ON "compliance_events"("status");
    CREATE INDEX "idx_compliance_events_deadline" ON "compliance_events"("deadline");
  END IF;
END $$;

DO $$ BEGIN
  IF to_regclass('public."document_templates"') IS NULL THEN
    CREATE TABLE "document_templates" (
        "id" TEXT NOT NULL,
        "country_id" TEXT NOT NULL,
        "jurisdiction_id" TEXT,
        "property_type" TEXT,
        "tenancy_type" TEXT,
        "name" TEXT NOT NULL,
        "version" INTEGER NOT NULL DEFAULT 1,
        "template_schema" JSONB NOT NULL,
        "mandatory_clauses" JSONB,
        "content" TEXT NOT NULL,
        "language" TEXT NOT NULL DEFAULT 'en',
        "active" BOOLEAN NOT NULL DEFAULT true,
        "effective_date" TIMESTAMP(3),
        "expiry_date" TIMESTAMP(3),
        "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMP(3) NOT NULL,

        CONSTRAINT "document_templates_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "document_templates_country_id_fkey" FOREIGN KEY ("country_id") REFERENCES "countries"("code") ON DELETE RESTRICT ON UPDATE CASCADE,
        CONSTRAINT "document_templates_jurisdiction_id_fkey" FOREIGN KEY ("jurisdiction_id") REFERENCES "jurisdictions"("id") ON DELETE SET NULL ON UPDATE CASCADE
    );
    ALTER TABLE "document_templates" ENABLE ROW LEVEL SECURITY;
    CREATE INDEX "idx_doc_templates_country" ON "document_templates"("country_id");
    CREATE INDEX "idx_doc_templates_jurisdiction" ON "document_templates"("jurisdiction_id");
    CREATE INDEX "idx_doc_templates_property" ON "document_templates"("property_type");
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "stamp_duty_authority_idx" ON "stamp_duty"("authority");

-- An estate can add units to an unpublished building without a marketplace listing.
ALTER TABLE "units" ALTER COLUMN "listing_id" DROP NOT NULL;

COMMIT;
