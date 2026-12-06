import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Building2, ChevronLeft, MapPin, ShieldCheck, Users } from 'lucide-react';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { AGENT_NAVIGATION } from '@/lib/navigation';
import { getCachedAgentEstate } from '@/lib/agent-workspace';
import { WorkspaceNav } from '@/components/agent/workspace/workspace-nav';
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
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));

  const { id } = await params;
  const estate = await getCachedAgentEstate(user.id, id);
  const base = `/dashboard/agent/properties/${id}`;

  if (!estate) {
    return (
      <DashboardShell navigation={AGENT_NAVIGATION} userRole={user.role} userName={user.fullName} userAvatar={user.avatarUrl || undefined} hideGlobalSearch>
        <AccessRestricted
          title="Workspace access restricted"
          description="This property is not assigned to you, or the mandate has been revoked or has expired. Ask the property owner to reassign it if you still need access."
        />
      </DashboardShell>
    );
  }

  const navItems = [
    { label: 'Overview', href: `${base}/overview` },
    { label: 'Assignment & mandate', href: `${base}/mandate` },
    { label: 'Listing information', href: `${base}/listings`, count: estate.stats.activeListings },
    { label: 'Photos & media', href: `${base}/documents` },
    { label: 'Pricing & availability', href: `${base}/units`, count: estate.stats.totalUnits },
    ...(estate.permissions.can('view_financials')
      ? [{ label: 'Financials', href: `${base}/financials` }]
      : []),
    ...(estate.permissions.can('manage_team')
      ? [{ label: 'Team', href: `${base}/team` }]
      : []),
    { label: 'Leads & inquiries', href: `${base}/leads` },
    { label: 'Inspections', href: `${base}/inspections` },
    { label: 'Verification & documents', href: `${base}/verification` },
    { label: 'Activity history', href: `${base}/activity` },
  ];

  return (
    <DashboardShell
      navigation={AGENT_NAVIGATION}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
      hideGlobalSearch
    >
      <ErrorBoundary>
        <div className="space-y-4">
          <div>
            <Link href="/dashboard/agent/properties" className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200">
              <ChevronLeft className="h-3.5 w-3.5" /> Managed properties
            </Link>
          </div>

          <header className="flex flex-col gap-4 rounded-xl border border-zinc-200 bg-white p-4 dark:border-[#27272a] dark:bg-[#121214] sm:flex-row">
            <div className="h-24 w-full shrink-0 overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-900 sm:w-32">
              {estate.coverImage ? (
                <img src={estate.coverImage} alt={estate.name} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <Building2 className="h-8 w-8 text-emerald-600/50" />
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">{estate.name}</h1>
                <StatusPill tone={statusTone(estate.verificationStatus)}>{estate.verificationStatus.replaceAll('_', ' ')}</StatusPill>
                <StatusPill tone={statusTone(estate.mandate.status)}>{MANDATE_LABELS[estate.mandate.type] ?? estate.mandate.type}</StatusPill>
              </div>
              <p className="mt-1 flex items-center gap-1 text-sm text-zinc-500 dark:text-zinc-400">
                <MapPin className="h-3.5 w-3.5" /> {estate.address}{estate.city ? `, ${estate.city}` : ''}, {estate.state}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" /> {estate.owner?.fullName || estate.owner?.email || 'Owner not provided'}</span>
                <span className="flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5" /> {estate.permissions.capabilities.length} permissions</span>
                {estate.mandate.unitRestriction.length > 0 && (
                  <StatusPill tone="warning">{estate.mandate.unitRestriction.length} units restricted</StatusPill>
                )}
                <span>{estate.stats.totalUnits} units · {estate.stats.occupancyRate}% occupied</span>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-start gap-2">
              <Link href={`${base}/units`} className="inline-flex h-9 items-center rounded-lg bg-emerald-600 px-3.5 text-sm font-medium text-white hover:bg-emerald-500">
                {estate.permissions.can('manage_units') ? 'Manage units' : 'View units'}
              </Link>
              <Link href={`${base}/mandate`} className="inline-flex h-9 items-center rounded-lg border border-zinc-200 px-3.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-[#27272a] dark:text-zinc-200 dark:hover:bg-zinc-900">
                Mandate
              </Link>
            </div>
          </header>

          <WorkspaceNav items={navItems} />
          <div>{children}</div>
        </div>
      </ErrorBoundary>
    </DashboardShell>
  );
}
