CREATE TABLE "shortlet_reviews" (
    "id" TEXT NOT NULL,
    "booking_id" TEXT NOT NULL,
    "rating" INTEGER NOT NULL CHECK ("rating" BETWEEN 1 AND 5),
    "cleanliness" INTEGER CHECK ("cleanliness" BETWEEN 1 AND 5),
    "accuracy" INTEGER CHECK ("accuracy" BETWEEN 1 AND 5),
    "check_in" INTEGER CHECK ("check_in" BETWEEN 1 AND 5),
    "communication" INTEGER CHECK ("communication" BETWEEN 1 AND 5),
    "location" INTEGER CHECK ("location" BETWEEN 1 AND 5),
    "value" INTEGER CHECK ("value" BETWEEN 1 AND 5),
    "comment" VARCHAR(2000) NOT NULL CHECK (length(btrim("comment")) > 0),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "shortlet_reviews_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "shortlet_reviews_booking_id_fkey" FOREIGN KEY ("booking_id")
        REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "shortlet_reviews_booking_id_key" ON "shortlet_reviews" ("booking_id");
CREATE INDEX "idx_shortlet_reviews_recent" ON "shortlet_reviews" ("created_at", "id");

-- Access goes through the server, which verifies the guest and redacts booking details.
ALTER TABLE "shortlet_reviews" ENABLE ROW LEVEL SECURITY;
