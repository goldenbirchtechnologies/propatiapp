import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ChevronRight, DoorOpen, MapPin, ShieldCheck, Users } from 'lucide-react';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { AGENT_NAVIGATION } from '@/lib/navigation';
import { getCachedAgentEstate } from '@/lib/agent-workspace';
import { PropertyHeader, SectionAction, WorkspaceNav } from '@/components/agent/workspace/workspace-nav';
import { PropertyArt } from '@/components/agent/workspace/property-art';
import styles from '@/components/agent/workspace/agent.module.css';
import { AccessRestricted, StatusPill, statusTone } from '@/components/agent/workspace/workspace-ui';

const MANDATE_LABELS: Record<string, string> = {
  exclusive: 'Exclusive mandate',
  cobrokered: 'Co-brokered mandate',
  direct: 'Direct listing',
};

export default async function EstateWorkspaceLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));

  const { id } = await params;
  const estate = await getCachedAgentEstate(user.id, id);
  const base = `/dashboard/agent/properties/${id}`;

  if (!estate) {
    return (
      <DashboardShell
        navigation={AGENT_NAVIGATION}
        userRole={user.role}
        userName={user.fullName}
        userAvatar={user.avatarUrl || undefined}
      >
        <AccessRestricted
          title="Workspace access restricted"
          description="This property is not assigned to you, or the mandate has been revoked or has expired. Ask the property owner to reassign it if you still need access."
        />
      </DashboardShell>
    );
  }

  const navItems = [
    { label: 'Overview', href: `${base}/overview` },
    { label: 'Units', href: `${base}/units`, count: estate.stats.totalUnits },
    { label: 'Listings', href: `${base}/listings`, count: estate.stats.activeListings },
    { label: 'Inspections', href: `${base}/inspections` },
    { label: 'Mandate', href: `${base}/mandate` },
    { label: 'Details', href: `${base}/information` },
    { label: 'Media & files', href: `${base}/documents` },
    { label: 'Leads', href: `${base}/leads` },
    { label: 'Verification', href: `${base}/verification` },
    { label: 'Activity', href: `${base}/activity` },
    ...(estate.permissions.can('contact_owner') ? [{ label: 'Owner', href: `${base}/owner` }] : []),
    ...(estate.permissions.can('view_financials')
      ? [{ label: 'Financials', href: `${base}/financials` }]
      : []),
    ...(estate.permissions.can('manage_team') ? [{ label: 'Team', href: `${base}/team` }] : []),
  ];
  const location = Array.from(
    new Set([estate.address, estate.city || estate.area, estate.state].filter(Boolean))
  ).join(', ');
  const restricted = estate.units.filter((unit) => !unit.managed).length;

  return (
    <DashboardShell
      navigation={AGENT_NAVIGATION}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >
      <ErrorBoundary>
        <div className={styles.page}>
          <PropertyHeader>
            <nav className={styles.crumbs} aria-label={copyText('workspace.breadcrumb')}>
              <Link href="/dashboard/agent/properties">{copyText('navigation.assignedProperties')}</Link>
              <ChevronRight size={14} />
              {estate.name}
            </nav>
            <header className={styles.entity}>
              <PropertyArt
                className={styles.cover}
                src={estate.coverImage}
                name={estate.name}
                category={estate.category}
              />
              <div className={styles.header}>
                <div>
                  <div className={styles.title}>
                    <h1>{estate.name}</h1>
                    <StatusPill tone={statusTone(estate.mandate.status)}>
                      {MANDATE_LABELS[estate.mandate.type]}
                    </StatusPill>
                    {restricted > 0 && <StatusPill tone="warning">{restricted} restricted</StatusPill>}
                  </div>
                  <p className={styles.meta}>
                    {location && (
                      <span className="capitalize">
                        <MapPin size={15} />
                        {location}
                      </span>
                    )}
                    <span>
                      <Users size={15} />
                      {estate.owner?.fullName || estate.owner?.email || 'Owner not provided'}
                    </span>
                    <Link href={`${base}/mandate`}>
                      <ShieldCheck size={15} />
                      {estate.permissions.capabilities.length} permissions
                    </Link>
                  </p>
                </div>
                <div className={styles.actions}>
                  <SectionAction className={styles.primary} href={`${base}/units`}>
                    <DoorOpen size={17} />
                    {estate.permissions.can('manage_units') ? copyText('workflow.units') : copyText('workspace.viewUnits')}
                  </SectionAction>
                </div>
              </div>
            </header>
            <WorkspaceNav label="Property sections" items={navItems} />
          </PropertyHeader>
          {children}
        </div>
      </ErrorBoundary>
    </DashboardShell>
  );
}
