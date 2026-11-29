ALTER TABLE "agent_viewings" ADD COLUMN IF NOT EXISTS "title" TEXT;
ALTER TABLE "agent_viewings" ADD COLUMN IF NOT EXISTS "appointment_type" TEXT NOT NULL DEFAULT 'tenant_viewing';
ALTER TABLE "agent_viewings" ADD COLUMN IF NOT EXISTS "meeting_type" TEXT NOT NULL DEFAULT 'physical';
ALTER TABLE "agent_viewings" ADD COLUMN IF NOT EXISTS "meeting_location" TEXT;
ALTER TABLE "agent_viewings" ADD COLUMN IF NOT EXISTS "meeting_url" TEXT;
ALTER TABLE "agent_viewings" ADD COLUMN IF NOT EXISTS "reminder_minutes" INTEGER;
