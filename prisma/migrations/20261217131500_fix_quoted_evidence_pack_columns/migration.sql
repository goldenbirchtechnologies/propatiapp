-- PostgreSQL folds unquoted identifiers to lowercase. The legacy camelCase
-- evidence_packs columns must therefore be referenced as quoted identifiers.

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
         NEW."fileUrls" IS DISTINCT FROM OLD."fileUrls" OR
         NEW.payments IS DISTINCT FROM OLD.payments OR
         NEW.messages IS DISTINCT FROM OLD.messages OR
         NEW."auditLogs" IS DISTINCT FROM OLD."auditLogs" OR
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
       NEW."fileUrls" IS DISTINCT FROM OLD."fileUrls" OR
       NEW.payments IS DISTINCT FROM OLD.payments OR
       NEW.messages IS DISTINCT FROM OLD.messages OR
       NEW."auditLogs" IS DISTINCT FROM OLD."auditLogs" OR
       NEW.metadata IS DISTINCT FROM OLD.metadata THEN
      RAISE EXCEPTION 'Revocation cannot alter sealed evidence';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
