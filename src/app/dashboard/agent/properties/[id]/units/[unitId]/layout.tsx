import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ChevronRight, ListChecks, CalendarDays } from 'lucide-react';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { getCachedAgentEstate, unitById, formatNaira } from '@/lib/agent-workspace';
import { SectionAction, WorkspaceNav } from '@/components/agent/workspace/workspace-nav';
import { PropertyArt } from '@/components/agent/workspace/property-art';
import styles from '@/components/agent/workspace/agent.module.css';
import { AccessRestricted, StatusPill } from '@/components/agent/workspace/workspace-ui';

export default async function UnitWorkspaceLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string; unitId: string }>;
}) {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));

  const { id, unitId } = await params;
  const estate = await getCachedAgentEstate(user.id, id);
  if (!estate) return null;

  const unit = unitById(estate, unitId);
  const base = `/dashboard/agent/properties/${estate.id}/units/${unitId}`;

  if (!unit) {
    return (
      <AccessRestricted
        title="Unit not found"
        description="This unit does not exist on the estate, or you no longer have access to it."
      />
    );
  }

  const navItems = [
    { label: 'Overview', href: `${base}/overview` },
    { label: 'Listing', href: `${base}/listing` },
    { label: 'Inspections', href: `${base}/inspections` },
    { label: 'Applicants', href: `${base}/applications` },
    { label: 'Tenant & lease', href: `${base}/tenancy` },
    { label: 'Documents', href: `${base}/documents` },
    { label: 'Activity', href: `${base}/activity` },
  ];
  const property = `/dashboard/agent/properties/${estate.id}`;
  const canList =
    unit.managed &&
    (estate.permissions.can('add_listings') || estate.permissions.can('publish_listings'));

  return (
    <>
      <nav className={styles.crumbs} aria-label={copyText('workspace.breadcrumb')}>
        <Link href="/dashboard/agent/properties">{copyText('navigation.assignedProperties')}</Link>
        <ChevronRight size={14} />
        <Link href={`${property}/overview`}>{estate.name}</Link>
        <ChevronRight size={14} />
        <Link href={`${property}/units`}>{copyText('common.units')}</Link>
        <ChevronRight size={14} />
        {unit.ref}
      </nav>
      <header className={styles.entity}>
        <PropertyArt src={unit.photo} name={unit.ref} category="unit" className={styles.cover} />
        <div className={styles.header}>
          <div>
            <div className={styles.title}>
              <h1>{unit.ref}</h1>
              <StatusPill tone={unit.occupancy === 'OCCUPIED' ? 'success' : 'info'}>
                {unit.occupancy.toLowerCase()}
              </StatusPill>
              {!unit.managed && <StatusPill tone="warning">{copyText('common.restricted')}</StatusPill>}
            </div>
            <p className={styles.meta}>
              {[
                unit.name !== unit.ref && unit.name,
                unit.type.replaceAll('_', ' '),
                unit.rent > 0 &&
                  `${formatNaira(unit.rent)}${unit.pricePeriod ? ' / ' + unit.pricePeriod : ''}`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          <div className={styles.actions}>
            {unit.managed && estate.permissions.can('manage_inspections') && (
              <SectionAction href={`${base}/inspections`} className={styles.secondary}>
                <CalendarDays size={16} /> {copyText('navigation.inspections')}
              </SectionAction>
            )}
            <SectionAction href={`${base}/listing`} className={styles.primary}>
              <ListChecks size={16} />
              {canList ? copyText('workflow.listing') : copyText('common.viewListing')}
            </SectionAction>
          </div>
        </div>
      </header>
      <WorkspaceNav items={navItems} label="Unit sections" />
      {children}
    </>
  );
}
