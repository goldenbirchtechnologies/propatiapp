-- Database-level backstops for legal records. Application checks remain useful
-- for friendly errors, but finalized/sealed state must not depend on one route.

CREATE OR REPLACE FUNCTION prevent_finalized_agreement_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.finalized_at IS NOT NULL AND (
    (NEW.status IS DISTINCT FROM OLD.status AND NEW.status NOT IN ('terminated', 'expired')) OR
    NEW.pdf_url IS DISTINCT FROM OLD.pdf_url OR
    NEW.pdf_content_hash IS DISTINCT FROM OLD.pdf_content_hash OR
    NEW.finalized_at IS DISTINCT FROM OLD.finalized_at OR
    NEW.lock_status IS DISTINCT FROM OLD.lock_status OR
    NEW.integrity_chain_hash IS DISTINCT FROM OLD.integrity_chain_hash OR
    NEW.template_vars IS DISTINCT FROM OLD.template_vars OR
    NEW.landlord_signed_at IS DISTINCT FROM OLD.landlord_signed_at OR
    NEW.tenant_signed_at IS DISTINCT FROM OLD.tenant_signed_at
  ) THEN
    RAISE EXCEPTION 'Finalized agreements are immutable';
  END IF;
  IF OLD.lock_status = 'immutable' AND NEW.lock_status IS DISTINCT FROM OLD.lock_status THEN
    RAISE EXCEPTION 'Immutable agreements cannot be unlocked';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS agreements_legal_integrity_guard ON agreements;
CREATE TRIGGER agreements_legal_integrity_guard
BEFORE UPDATE ON agreements
FOR EACH ROW EXECUTE FUNCTION prevent_finalized_agreement_mutation();

CREATE OR REPLACE FUNCTION prevent_finalized_signature_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM agreements WHERE id = OLD.agreement_id AND lock_status = 'immutable') THEN
    RAISE EXCEPTION 'Signatures on immutable agreements are append-only';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS agreement_signatures_legal_integrity_guard ON agreement_signatures;
CREATE TRIGGER agreement_signatures_legal_integrity_guard
BEFORE UPDATE OR DELETE ON agreement_signatures
FOR EACH ROW EXECUTE FUNCTION prevent_finalized_signature_mutation();

CREATE OR REPLACE FUNCTION prevent_finalized_signing_file_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM agreements WHERE id = OLD.agreement_id AND lock_status = 'immutable') THEN
    RAISE EXCEPTION 'Signing files on immutable agreements are immutable';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS agreement_signing_files_legal_integrity_guard ON agreement_signing_files;
CREATE TRIGGER agreement_signing_files_legal_integrity_guard
BEFORE UPDATE OR DELETE ON agreement_signing_files
FOR EACH ROW EXECUTE FUNCTION prevent_finalized_signing_file_mutation();

CREATE OR REPLACE FUNCTION prevent_stamp_linkage_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.linkage_hash IS NOT NULL AND (
    NEW.agreement_pdf_hash IS DISTINCT FROM OLD.agreement_pdf_hash OR
    NEW.certificate_hash IS DISTINCT FROM OLD.certificate_hash OR
    NEW.linkage_hash IS DISTINCT FROM OLD.linkage_hash OR
    NEW.certificate_number IS DISTINCT FROM OLD.certificate_number OR
    NEW.paid_at IS DISTINCT FROM OLD.paid_at
  ) THEN
    RAISE EXCEPTION 'Stamped agreement linkage is immutable';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS stamp_duty_linkage_guard ON stamp_duty;
CREATE TRIGGER stamp_duty_linkage_guard
BEFORE UPDATE ON stamp_duty
FOR EACH ROW EXECUTE FUNCTION prevent_stamp_linkage_mutation();

CREATE OR REPLACE FUNCTION prevent_sealed_evidence_pack_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.status = 'revoked' THEN
    RAISE EXCEPTION 'Revoked evidence packs are immutable';
  END IF;
  IF OLD.status = 'sealed' THEN
    IF NEW.status = 'sealed' THEN
      IF NEW.seal_hash IS DISTINCT FROM OLD.seal_hash OR
         NEW.sealed_at IS DISTINCT FROM OLD.sealed_at OR
         NEW.sealed_by IS DISTINCT FROM OLD.sealed_by OR
         NEW.exhibit_count IS DISTINCT FROM OLD.exhibit_count OR
         NEW.file_urls IS DISTINCT FROM OLD.file_urls OR
         NEW.payments IS DISTINCT FROM OLD.payments OR
         NEW.messages IS DISTINCT FROM OLD.messages OR
         NEW.audit_logs IS DISTINCT FROM OLD.audit_logs OR
         NEW.metadata IS DISTINCT FROM OLD.metadata THEN
        RAISE EXCEPTION 'Sealed evidence packs are immutable';
      END IF;
      RETURN NEW;
    END IF;
    IF NEW.status <> 'revoked' THEN
      RAISE EXCEPTION 'Sealed evidence packs are immutable';
    END IF;
    IF NEW.seal_hash IS DISTINCT FROM OLD.seal_hash OR
       NEW.sealed_at IS DISTINCT FROM OLD.sealed_at OR
       NEW.sealed_by IS DISTINCT FROM OLD.sealed_by OR
       NEW.exhibit_count IS DISTINCT FROM OLD.exhibit_count OR
       NEW.file_urls IS DISTINCT FROM OLD.file_urls OR
       NEW.payments IS DISTINCT FROM OLD.payments OR
       NEW.messages IS DISTINCT FROM OLD.messages OR
       NEW.audit_logs IS DISTINCT FROM OLD.audit_logs OR
       NEW.metadata IS DISTINCT FROM OLD.metadata THEN
      RAISE EXCEPTION 'Revocation cannot alter sealed evidence';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS evidence_packs_legal_integrity_guard ON evidence_packs;
CREATE TRIGGER evidence_packs_legal_integrity_guard
BEFORE UPDATE ON evidence_packs
FOR EACH ROW EXECUTE FUNCTION prevent_sealed_evidence_pack_mutation();

CREATE OR REPLACE FUNCTION prevent_evidence_custody_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Evidence custody entries are append-only';
END;
$$;

DROP TRIGGER IF EXISTS evidence_custody_append_only ON evidence_custody_entries;
CREATE TRIGGER evidence_custody_append_only
BEFORE UPDATE OR DELETE ON evidence_custody_entries
FOR EACH ROW EXECUTE FUNCTION prevent_evidence_custody_mutation();

CREATE OR REPLACE FUNCTION prevent_sealed_exhibit_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM evidence_packs
    WHERE id = COALESCE(OLD.pack_id, NEW.pack_id)
      AND status IN ('sealed', 'revoked')
  ) THEN
    RAISE EXCEPTION 'Exhibits in sealed evidence packs are immutable';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS evidence_exhibits_immutable_after_seal ON evidence_exhibits;
CREATE TRIGGER evidence_exhibits_immutable_after_seal
BEFORE UPDATE OR DELETE ON evidence_exhibits
FOR EACH ROW EXECUTE FUNCTION prevent_sealed_exhibit_mutation();

CREATE OR REPLACE FUNCTION prevent_locked_document_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.legal_hold AND (
    NEW.url IS DISTINCT FROM OLD.url OR
    NEW.version IS DISTINCT FROM OLD.version OR
    NEW.current_version IS DISTINCT FROM OLD.current_version OR
    NEW.chain_hash IS DISTINCT FROM OLD.chain_hash OR
    NEW.legal_hold IS DISTINCT FROM OLD.legal_hold OR
    NEW.locked_at IS DISTINCT FROM OLD.locked_at OR
    NEW.locked_by IS DISTINCT FROM OLD.locked_by
  ) THEN
    RAISE EXCEPTION 'Documents on legal hold are immutable';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS documents_legal_integrity_guard ON documents;
CREATE TRIGGER documents_legal_integrity_guard
BEFORE UPDATE ON documents
FOR EACH ROW EXECUTE FUNCTION prevent_locked_document_mutation();

CREATE OR REPLACE FUNCTION prevent_locked_document_version_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM documents WHERE id = OLD.document_id AND legal_hold) THEN
    RAISE EXCEPTION 'Document versions on legal hold are immutable';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS document_versions_legal_integrity_guard ON document_versions;
CREATE TRIGGER document_versions_legal_integrity_guard
BEFORE UPDATE OR DELETE ON document_versions
FOR EACH ROW EXECUTE FUNCTION prevent_locked_document_version_mutation();
