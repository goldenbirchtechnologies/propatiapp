-- Saved properties are the tenant-facing implementation of saved searches.
-- Count both records against the same tenant search allowance.
CREATE OR REPLACE FUNCTION public.billing_usage(uid text, metric text) RETURNS integer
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
 WHEN 'searches' THEN RETURN (
   SELECT count(*) FROM saved_searches WHERE "userId"=uid
 ) + (
   SELECT count(*) FROM saved_listings WHERE user_id=uid
 );
 WHEN 'applications' THEN RETURN (SELECT count(*) FROM applications WHERE tenant_id=uid AND status IN ('pending','under_review'));
 ELSE RAISE EXCEPTION 'Unknown billing metric %',metric;
 END CASE;
END $$;

-- Keep direct database writes subject to the same allowance as the API route.
CREATE FUNCTION public.billing_saved_listing_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  PERFORM billing_check(NEW.user_id, 'searches');
  RETURN NEW;
END $$;

CREATE TRIGGER billing_saved_listing_guard
AFTER INSERT ON saved_listings
FOR EACH ROW EXECUTE FUNCTION public.billing_saved_listing_guard();

REVOKE EXECUTE ON FUNCTION public.billing_saved_listing_guard() FROM PUBLIC;
