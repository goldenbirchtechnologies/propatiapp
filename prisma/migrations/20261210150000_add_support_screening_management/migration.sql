ALTER TYPE "ScreeningCallStatus" ADD VALUE IF NOT EXISTS 'awaiting_confirmation';
ALTER TYPE "ScreeningCallStatus" ADD VALUE IF NOT EXISTS 'in_progress';
ALTER TYPE "ScreeningCallStatus" ADD VALUE IF NOT EXISTS 'awaiting_results';
ALTER TYPE "ScreeningCallStatus" ADD VALUE IF NOT EXISTS 'rescheduled';

ALTER TABLE "screening_calls"
  ADD COLUMN "meeting_method" TEXT,
  ADD COLUMN "meeting_link" TEXT,
  ADD COLUMN "time_zone" TEXT NOT NULL DEFAULT 'Africa/Lagos',
  ADD COLUMN "consent_status" TEXT NOT NULL DEFAULT 'not_requested',
  ADD COLUMN "requirements" JSONB,
  ADD COLUMN "result_summary" TEXT,
  ADD COLUMN "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE TYPE "SupportTicketDepartment" AS ENUM (
  'account_identity', 'properties_listings', 'property_discovery',
  'tenancy_agreements', 'payments_finance', 'maintenance_facilities',
  'shortlet_reservations', 'legal_documentation', 'business_organisation',
  'technical_support', 'privacy_compliance', 'safety_fraud_disputes'
);

CREATE TYPE "SupportTicketStatus" AS ENUM (
  'open', 'awaiting_support', 'awaiting_user', 'in_progress',
  'escalated', 'resolved', 'closed'
);

CREATE TYPE "SupportTicketPriority" AS ENUM ('low', 'normal', 'high', 'urgent');
CREATE TYPE "SupportArticleStatus" AS ENUM ('draft', 'published', 'archived');

CREATE TABLE "support_tickets" (
  "id" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "requester_id" TEXT NOT NULL,
  "requester_role" "UserRole" NOT NULL,
  "organisation_id" TEXT,
  "department" "SupportTicketDepartment" NOT NULL,
  "category" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "priority" "SupportTicketPriority" NOT NULL DEFAULT 'normal',
  "status" "SupportTicketStatus" NOT NULL DEFAULT 'open',
  "assigned_to_id" TEXT,
  "related_listing_id" TEXT,
  "related_property_id" TEXT,
  "related_agreement_id" TEXT,
  "related_transaction_id" TEXT,
  "related_booking_id" TEXT,
  "related_maintenance_ticket_id" TEXT,
  "preferred_contact_method" TEXT,
  "last_responded_at" TIMESTAMP(3),
  "resolved_at" TIMESTAMP(3),
  "closed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "support_messages" (
  "id" TEXT NOT NULL,
  "ticket_id" TEXT NOT NULL,
  "author_id" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "internal" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "support_messages_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "support_attachments" (
  "id" TEXT NOT NULL,
  "ticket_id" TEXT NOT NULL,
  "message_id" TEXT,
  "uploader_id" TEXT NOT NULL,
  "file_name" TEXT NOT NULL,
  "mime_type" TEXT NOT NULL,
  "size_bytes" INTEGER NOT NULL,
  "url" TEXT NOT NULL,
  "public_id" TEXT,
  "resource_type" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "support_attachments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "support_ticket_activities" (
  "id" TEXT NOT NULL,
  "ticket_id" TEXT NOT NULL,
  "actor_id" TEXT,
  "kind" TEXT NOT NULL,
  "note" TEXT,
  "from_status" "SupportTicketStatus",
  "to_status" "SupportTicketStatus",
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "support_ticket_activities_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "support_articles" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "excerpt" TEXT,
  "content" TEXT NOT NULL,
  "department" "SupportTicketDepartment" NOT NULL,
  "status" "SupportArticleStatus" NOT NULL DEFAULT 'draft',
  "visible_to_roles" "UserRole"[] NOT NULL,
  "reading_time_minutes" INTEGER NOT NULL DEFAULT 3,
  "view_count" INTEGER NOT NULL DEFAULT 0,
  "author_id" TEXT,
  "published_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "support_articles_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "support_article_feedback" (
  "id" TEXT NOT NULL,
  "article_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "helpful" BOOLEAN NOT NULL,
  "comment" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "support_article_feedback_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "support_tickets_reference_key" ON "support_tickets"("reference");
CREATE INDEX "support_tickets_requester_id_created_at_idx" ON "support_tickets"("requester_id", "created_at");
CREATE INDEX "support_tickets_status_department_updated_at_idx" ON "support_tickets"("status", "department", "updated_at");
CREATE INDEX "support_tickets_organisation_id_created_at_idx" ON "support_tickets"("organisation_id", "created_at");
CREATE INDEX "support_tickets_related_maintenance_ticket_id_idx" ON "support_tickets"("related_maintenance_ticket_id");
CREATE INDEX "support_messages_ticket_id_created_at_idx" ON "support_messages"("ticket_id", "created_at");
CREATE INDEX "support_attachments_ticket_id_created_at_idx" ON "support_attachments"("ticket_id", "created_at");
CREATE INDEX "support_ticket_activities_ticket_id_created_at_idx" ON "support_ticket_activities"("ticket_id", "created_at");
CREATE UNIQUE INDEX "support_articles_slug_key" ON "support_articles"("slug");
CREATE INDEX "support_articles_status_department_updated_at_idx" ON "support_articles"("status", "department", "updated_at");
CREATE UNIQUE INDEX "support_article_feedback_article_id_user_id_key" ON "support_article_feedback"("article_id", "user_id");
CREATE INDEX "support_article_feedback_article_id_helpful_idx" ON "support_article_feedback"("article_id", "helpful");

ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_assigned_to_id_fkey" FOREIGN KEY ("assigned_to_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_related_listing_id_fkey" FOREIGN KEY ("related_listing_id") REFERENCES "listings"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_related_property_id_fkey" FOREIGN KEY ("related_property_id") REFERENCES "properties"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_related_agreement_id_fkey" FOREIGN KEY ("related_agreement_id") REFERENCES "agreements"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_related_transaction_id_fkey" FOREIGN KEY ("related_transaction_id") REFERENCES "transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_related_booking_id_fkey" FOREIGN KEY ("related_booking_id") REFERENCES "bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_related_maintenance_ticket_id_fkey" FOREIGN KEY ("related_maintenance_ticket_id") REFERENCES "maintenance_tickets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "support_messages" ADD CONSTRAINT "support_messages_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "support_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "support_messages" ADD CONSTRAINT "support_messages_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "support_attachments" ADD CONSTRAINT "support_attachments_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "support_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "support_attachments" ADD CONSTRAINT "support_attachments_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "support_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "support_attachments" ADD CONSTRAINT "support_attachments_uploader_id_fkey" FOREIGN KEY ("uploader_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "support_ticket_activities" ADD CONSTRAINT "support_ticket_activities_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "support_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "support_ticket_activities" ADD CONSTRAINT "support_ticket_activities_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "support_articles" ADD CONSTRAINT "support_articles_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "support_article_feedback" ADD CONSTRAINT "support_article_feedback_article_id_fkey" FOREIGN KEY ("article_id") REFERENCES "support_articles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "support_article_feedback" ADD CONSTRAINT "support_article_feedback_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "support_tickets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "support_messages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "support_attachments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "support_ticket_activities" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "support_articles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "support_article_feedback" ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE api_role TEXT;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON TABLE support_tickets, support_messages, support_attachments, support_ticket_activities, support_articles, support_article_feedback FROM %I', api_role);
    END IF;
  END LOOP;
END $$;
