-- AlterTable
ALTER TABLE "organisations" ALTER COLUMN "plan_tier" SET DEFAULT 'free',
ALTER COLUMN "max_units" SET DEFAULT 15,
ALTER COLUMN "max_seats" SET DEFAULT 2;

-- CreateTable
CREATE TABLE "billing_accounts" (
    "userId" TEXT NOT NULL,
    "plan" TEXT NOT NULL,
    "cadence" TEXT NOT NULL,
    "start" TIMESTAMPTZ(3) NOT NULL,
    "end" TIMESTAMPTZ(3) NOT NULL,
    "trialUsed" BOOLEAN NOT NULL DEFAULT false,
    "autoRenew" BOOLEAN NOT NULL DEFAULT false,
    "nextPlan" TEXT,
    "nextCadence" TEXT,
    "authorization" TEXT,
    "email" TEXT,
    "customer" TEXT,
    "revision" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "billing_accounts_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "billing_invoices" (
    "reference" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "plan" TEXT NOT NULL,
    "cadence" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "vat" INTEGER NOT NULL,
    "start" TIMESTAMPTZ(3) NOT NULL,
    "end" TIMESTAMPTZ(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "revision" INTEGER NOT NULL,
    "email" TEXT NOT NULL,
    "recurring" BOOLEAN NOT NULL,
    "providerId" TEXT,
    "checkout" TEXT,
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "billing_invoices_pkey" PRIMARY KEY ("reference")
);

-- CreateTable
CREATE TABLE "saved_searches" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "saved_searches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "listing_boosts" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "listing_boosts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "billing_accounts_autoRenew_end_idx" ON "billing_accounts"("autoRenew", "end");

-- CreateIndex
CREATE UNIQUE INDEX "billing_invoices_providerId_key" ON "billing_invoices"("providerId");

-- CreateIndex
CREATE INDEX "billing_invoices_userId_createdAt_idx" ON "billing_invoices"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "saved_searches_userId_url_key" ON "saved_searches"("userId", "url");

-- CreateIndex
CREATE INDEX "listing_boosts_agentId_createdAt_idx" ON "listing_boosts"("agentId", "createdAt");


-- Only the server database role accesses billing, including encrypted authorizations.
ALTER TABLE billing_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE saved_searches ENABLE ROW LEVEL SECURITY;
ALTER TABLE listing_boosts ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing_accounts ADD FOREIGN KEY ("userId") REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE billing_invoices ADD FOREIGN KEY ("userId") REFERENCES users(id);
ALTER TABLE saved_searches ADD FOREIGN KEY ("userId") REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE listing_boosts ADD FOREIGN KEY ("agentId") REFERENCES users(id) ON DELETE CASCADE;
CREATE UNIQUE INDEX billing_one_pending ON billing_invoices("userId") WHERE status='pending';
CREATE INDEX billing_organisations_owner ON organisations(owner_id);
CREATE INDEX billing_agent_leads_month ON agent_leads(agent_id,created_at);

-- Snapshot of src/config/plans.json. A parity test requires a migration for quota changes.
CREATE FUNCTION public.billing_limits(uid text) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = public, pg_temp AS $$
 SELECT '{"LANDLORD_FREE":{"properties":2,"propertyDrafts":5,"listings":2,"drafts":5,"seats":1,"assignments":1},"LANDLORD_PRO":{"properties":25,"propertyDrafts":50,"listings":50,"drafts":50,"seats":5,"assignments":10},"LANDLORD_PORTFOLIO":{"properties":100,"propertyDrafts":250,"listings":250,"drafts":250,"seats":15,"assignments":50},"AGENT_FREE":{"listings":20,"leads":30,"boosts":0,"seats":1},"AGENT_PRO":{"listings":100,"leads":250,"boosts":2,"seats":3},"AGENT_AGENCY":{"listings":500,"leads":1000,"boosts":10,"seats":10},"ESTATE_FREE":{"estates":1,"buildings":3,"units":15,"seats":2,"residents":25,"listings":15},"ESTATE_STARTER":{"estates":2,"buildings":15,"units":75,"seats":4,"residents":150,"listings":75},"ESTATE_GROWTH":{"estates":5,"buildings":50,"units":250,"seats":10,"residents":750,"listings":250},"ESTATE_BUSINESS":{"estates":10,"buildings":100,"units":500,"seats":25,"residents":1500,"listings":500},"TENANT_FREE":{"searches":5,"applications":3},"TENANT_VERIFIED":{"searches":20,"applications":10}}'::jsonb ->
 CASE WHEN a.plan LIKE (CASE WHEN u.role='estate_manager' THEN 'ESTATE' ELSE upper(u.role::text) END || '\_%')
   AND a."end" + CASE WHEN a."autoRenew" THEN interval '7 days' ELSE interval '0' END > now()
   AND (a.plan <> 'TENANT_VERIFIED' OR u.nin_verified OR u.id_verified)
 THEN a.plan ELSE (CASE WHEN u.role='estate_manager' THEN 'ESTATE' ELSE upper(u.role::text) END || '_FREE') END
 FROM users u LEFT JOIN billing_accounts a ON a."userId"=u.id WHERE u.id=uid
$$;

CREATE FUNCTION public.billing_usage(uid text, metric text) RETURNS integer
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE month_start timestamp := date_trunc('month',now() at time zone 'Africa/Lagos') - interval '1 hour';
BEGIN
 CASE metric
 WHEN 'properties' THEN RETURN (SELECT count(*) FROM properties WHERE owner_id=uid AND onboarding_status IN ('submitted','verified'));
 WHEN 'propertyDrafts' THEN RETURN (SELECT count(*) FROM properties WHERE owner_id=uid AND onboarding_status='draft');
 WHEN 'drafts' THEN RETURN (SELECT count(*) FROM listings WHERE owner_id=uid AND status='draft');
 WHEN 'listings' THEN RETURN (SELECT count(*) FROM (
    SELECT l.id FROM listings l LEFT JOIN units t ON t.id=l.unit_id LEFT JOIN organisations o ON o.id=t.organization_id
      WHERE l.status='active' AND (coalesce(o.owner_id,l.owner_id)=uid OR l.agent_id=uid)
    UNION SELECT listing_id FROM agent_assignments WHERE agent_id=uid AND status='active' AND (effective_until IS NULL OR effective_until>now())
    UNION SELECT source_listing_id FROM marketing_listings m JOIN agent_assignments a ON a.id=m.assignment_id
      WHERE m.agent_id=uid AND m.status='published' AND a.status='active' AND (a.effective_until IS NULL OR a.effective_until>now())
 ) advertised);
 WHEN 'assignments' THEN RETURN (SELECT count(*) FROM (
    SELECT a.id FROM agent_assignments a JOIN listings l ON l.id=a.listing_id WHERE l.owner_id=uid AND a.status='active' AND (a.effective_until IS NULL OR a.effective_until>now())
    UNION ALL SELECT a.id FROM agent_property_assignments a JOIN properties p ON p.id=a.property_id WHERE p.owner_id=uid AND a.status='active' AND (a.effective_until IS NULL OR a.effective_until>now())
 ) assigned);
 WHEN 'estates' THEN RETURN (SELECT count(*) FROM organisations WHERE owner_id=uid);
 WHEN 'units' THEN RETURN (SELECT count(*) FROM units t JOIN organisations o ON o.id=t.organization_id WHERE o.owner_id=uid);
 WHEN 'buildings' THEN RETURN (SELECT count(*) FROM buildings b JOIN organisations o ON o.id=b.organization_id WHERE o.owner_id=uid AND NOT b.is_archived);
 WHEN 'residents' THEN RETURN (SELECT count(DISTINCT current_tenant_id) FROM units t JOIN organisations o ON o.id=t.organization_id WHERE o.owner_id=uid);
 WHEN 'seats' THEN RETURN 1+(SELECT count(DISTINCT coalesce(m.user_id,m.id)) FROM org_members m JOIN organisations o ON o.id=m.org_id WHERE o.owner_id=uid AND m.user_id IS DISTINCT FROM uid AND m.status IN ('active','pending'));
 WHEN 'leads' THEN RETURN (SELECT count(*) FROM agent_leads WHERE agent_id=uid AND created_at >= month_start);
 WHEN 'boosts' THEN RETURN (SELECT count(*) FROM listing_boosts WHERE "agentId"=uid AND "createdAt" >= month_start);
 WHEN 'searches' THEN RETURN (SELECT count(*) FROM saved_searches WHERE "userId"=uid);
 WHEN 'applications' THEN RETURN (SELECT count(*) FROM applications WHERE tenant_id=uid AND status IN ('pending','under_review'));
 ELSE RAISE EXCEPTION 'Unknown billing metric %',metric;
 END CASE;
END $$;

CREATE FUNCTION public.billing_check(uid text, metric text) RETURNS void
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE cap integer;
BEGIN
 IF uid IS NULL THEN RETURN; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(uid, 731));
 cap := (billing_limits(uid)->>metric)::integer;
 IF cap IS NOT NULL AND billing_usage(uid,metric)>cap THEN
   RAISE EXCEPTION 'PLAN_LIMIT:%:%',metric,cap;
 END IF;
END $$;

-- AFTER triggers see the whole batch, including createMany and nested writes.
CREATE FUNCTION public.billing_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE uid text;
BEGIN
 CASE TG_TABLE_NAME
 WHEN 'properties' THEN
   IF NEW.onboarding_status <> 'archived' THEN PERFORM billing_check(NEW.owner_id,CASE WHEN NEW.onboarding_status='draft' THEN 'propertyDrafts' ELSE 'properties' END); END IF;
 WHEN 'listings' THEN
   IF NEW.status='active' THEN
     SELECT o.owner_id INTO uid FROM units t JOIN organisations o ON o.id=t.organization_id WHERE t.id=NEW.unit_id;
     PERFORM billing_check(coalesce(uid,NEW.owner_id),'listings');
     PERFORM billing_check(NEW.agent_id,'listings');
   ELSIF NEW.status='draft' THEN PERFORM billing_check(NEW.owner_id,'drafts'); END IF;
 WHEN 'applications' THEN IF NEW.status IN ('pending','under_review') THEN PERFORM billing_check(NEW.tenant_id,'applications'); END IF;
 WHEN 'saved_searches' THEN PERFORM billing_check(NEW."userId",'searches');
 WHEN 'listing_boosts' THEN PERFORM billing_check(NEW."agentId",'boosts');
 WHEN 'agent_leads' THEN PERFORM billing_check(NEW.agent_id,'leads');
 WHEN 'agent_assignments' THEN
   IF NEW.status='active' THEN
     SELECT owner_id INTO uid FROM listings WHERE id=NEW.listing_id;
     PERFORM billing_check(uid,'assignments');
     PERFORM billing_check(NEW.agent_id,'listings');
   END IF;
 WHEN 'agent_property_assignments' THEN
   IF NEW.status='active' THEN
     SELECT owner_id INTO uid FROM properties WHERE id=NEW.property_id;
     PERFORM billing_check(uid,'assignments');
   END IF;
 WHEN 'marketing_listings' THEN IF NEW.status='published' THEN PERFORM billing_check(NEW.agent_id,'listings'); END IF;
 WHEN 'organisations' THEN PERFORM billing_check(NEW.owner_id,'estates');
 WHEN 'org_members' THEN
   SELECT owner_id INTO uid FROM organisations WHERE id=NEW.org_id;
   IF NEW.status<>'removed' THEN PERFORM billing_check(uid,'seats'); END IF;
 WHEN 'buildings' THEN
   SELECT owner_id INTO uid FROM organisations WHERE id=NEW.organization_id;
   IF NOT NEW.is_archived THEN PERFORM billing_check(uid,'buildings'); END IF;
 WHEN 'units' THEN
   SELECT owner_id INTO uid FROM organisations WHERE id=NEW.organization_id;
   IF TG_OP='INSERT' OR NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN PERFORM billing_check(uid,'units'); END IF;
   IF NEW.current_tenant_id IS NOT NULL THEN PERFORM billing_check(uid,'residents'); END IF;
 END CASE;
 RETURN NEW;
END $$;
CREATE TRIGGER billing_guard AFTER INSERT OR UPDATE OF onboarding_status,owner_id ON properties FOR EACH ROW EXECUTE FUNCTION billing_guard();
CREATE TRIGGER billing_guard AFTER INSERT OR UPDATE OF status,owner_id,unit_id,agent_id ON listings FOR EACH ROW EXECUTE FUNCTION billing_guard();
CREATE TRIGGER billing_guard AFTER INSERT OR UPDATE OF status,tenant_id ON applications FOR EACH ROW EXECUTE FUNCTION billing_guard();
CREATE TRIGGER billing_guard AFTER INSERT ON saved_searches FOR EACH ROW EXECUTE FUNCTION billing_guard();
CREATE TRIGGER billing_guard AFTER INSERT ON listing_boosts FOR EACH ROW EXECUTE FUNCTION billing_guard();
CREATE TRIGGER billing_guard AFTER INSERT OR UPDATE OF agent_id ON agent_leads FOR EACH ROW EXECUTE FUNCTION billing_guard();
CREATE TRIGGER billing_guard AFTER INSERT OR UPDATE OF status,agent_id,listing_id,effective_until ON agent_assignments FOR EACH ROW EXECUTE FUNCTION billing_guard();
CREATE TRIGGER billing_guard AFTER INSERT OR UPDATE OF status,property_id,effective_until ON agent_property_assignments FOR EACH ROW EXECUTE FUNCTION billing_guard();
CREATE TRIGGER billing_guard AFTER INSERT OR UPDATE OF status,agent_id ON marketing_listings FOR EACH ROW EXECUTE FUNCTION billing_guard();
CREATE TRIGGER billing_guard AFTER INSERT OR UPDATE OF owner_id ON organisations FOR EACH ROW EXECUTE FUNCTION billing_guard();
CREATE TRIGGER billing_guard AFTER INSERT OR UPDATE OF status,org_id,user_id ON org_members FOR EACH ROW EXECUTE FUNCTION billing_guard();
CREATE TRIGGER billing_guard AFTER INSERT OR UPDATE OF organization_id,is_archived ON buildings FOR EACH ROW EXECUTE FUNCTION billing_guard();
CREATE TRIGGER billing_guard AFTER INSERT OR UPDATE OF organization_id,current_tenant_id ON units FOR EACH ROW EXECUTE FUNCTION billing_guard();
REVOKE EXECUTE ON FUNCTION billing_guard(),billing_usage(text,text),billing_limits(text),billing_check(text,text) FROM PUBLIC;
