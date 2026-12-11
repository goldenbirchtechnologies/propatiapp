-- AlterTable
ALTER TABLE "user_mfa" ADD COLUMN     "failed_attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "last_totp_counter" BIGINT,
ADD COLUMN     "locked_until" TIMESTAMP(3),
ADD COLUMN     "pending_expires_at" TIMESTAMP(3),
ADD COLUMN     "recovery_codes_generated_at" TIMESTAMP(3),
ADD COLUMN     "replacement_secret_enc" TEXT,
ADD COLUMN     "sms_backup_enabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "sms_backup_phone_hash" VARCHAR(64),
ADD COLUMN     "sms_backup_verified_at" TIMESTAMP(3),
ADD COLUMN     "sms_code_attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "sms_code_expires_at" TIMESTAMP(3),
ADD COLUMN     "sms_code_hash" VARCHAR(64),
ADD COLUMN     "sms_code_purpose" VARCHAR(16);

-- CreateTable
CREATE TABLE "user_security_events" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "event_type" VARCHAR(64) NOT NULL,
    "status" VARCHAR(16) NOT NULL DEFAULT 'success',
    "user_agent" VARCHAR(500),
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_security_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_trusted_devices" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "user_agent" VARCHAR(500),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_used_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_trusted_devices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_user_security_events_user_created" ON "user_security_events"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "idx_user_security_events_user_type_created" ON "user_security_events"("user_id", "event_type", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "user_trusted_devices_token_hash_key" ON "user_trusted_devices"("token_hash");

-- CreateIndex
CREATE INDEX "idx_user_trusted_devices_user_expires" ON "user_trusted_devices"("user_id", "expires_at");

-- AddForeignKey
ALTER TABLE "user_security_events" ADD CONSTRAINT "user_security_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_trusted_devices" ADD CONSTRAINT "user_trusted_devices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
