ALTER TABLE "conversations"
ADD COLUMN "booking_id" TEXT;

CREATE UNIQUE INDEX "idx_conversations_booking"
ON "conversations"("booking_id");

ALTER TABLE "conversations"
ADD CONSTRAINT "conversations_booking_id_fkey"
FOREIGN KEY ("booking_id") REFERENCES "bookings"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
