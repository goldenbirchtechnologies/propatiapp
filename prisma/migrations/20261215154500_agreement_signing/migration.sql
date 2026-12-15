CREATE TABLE "agreement_signing_files" (
  "agreement_id" TEXT PRIMARY KEY REFERENCES "agreements"("id") ON DELETE CASCADE,
  "original" BYTEA NOT NULL,
  "current" BYTEA NOT NULL,
  "original_hash" TEXT NOT NULL,
  "current_hash" TEXT NOT NULL,
  "fields" JSONB NOT NULL
);
CREATE TABLE "agreement_uploads" (
  "document_id" TEXT PRIMARY KEY REFERENCES "documents"("id") ON DELETE CASCADE,
  "original" BYTEA NOT NULL,
  "converted" BYTEA
);
ALTER TABLE "agreement_signing_files" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "agreement_uploads" ENABLE ROW LEVEL SECURITY;
