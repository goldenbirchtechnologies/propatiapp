import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ChevronLeft, Home } from 'lucide-react';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { getCachedAgentEstate, unitById, formatNaira } from '@/lib/agent-workspace';
import { WorkspaceNav } from '@/components/agent/workspace/workspace-nav';
import { AccessRestricted, StatusPill, statusTone } from '@/components/agent/workspace/workspace-ui';

export default async function UnitWorkspaceLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string; unitId: string }>;
}) {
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
    { label: 'Unit overview', href: `${base}/overview` },
    { label: 'Listing management', href: `${base}/listing` },
    { label: 'Inspections & viewings', href: `${base}/inspections` },
    { label: 'Applicants & enquiries', href: `${base}/applications` },
    { label: 'Tenant & lease', href: `${base}/tenancy` },
    { label: 'Documents', href: `${base}/documents` },
    { label: 'Activity', href: `${base}/activity` },
  ];

  return (
    <div className="space-y-4">
      <div>
        <Link href={`/dashboard/agent/properties/${estate.id}/units`} className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200">
          <ChevronLeft className="h-3.5 w-3.5" /> {estate.name} units
        </Link>
      </div>

      <header className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-[#27272a] dark:bg-[#121214] sm:flex-row sm:items-center">
        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-900">
          {unit.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={unit.photo} alt={unit.ref} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center">
              <Home className="h-6 w-6 text-emerald-600/50" />
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl text-lg font-semibold text-zinc-900 dark:text-white tracking-tight">{unit.ref}</h1>
            <StatusPill tone={unit.occupancy === 'OCCUPIED' ? 'success' : 'info'}>{unit.occupancy.toLowerCase()}</StatusPill>
            <StatusPill tone={unit.isListed ? 'success' : unit.listingStatus ? 'warning' : 'neutral'}>
              {unit.isListed ? 'listed' : unit.listingStatus?.replaceAll('_', ' ') ?? 'not listed'}
            </StatusPill>
            {!unit.managed && <StatusPill tone="danger">restricted</StatusPill>}
          </div>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            {unit.name} · {unit.type.replaceAll('_', ' ')} · {formatNaira(unit.rent)}{unit.pricePeriod ? ` /${unit.pricePeriod}` : ''}
          </p>
        </div>
        <Link href={`${base}/listing`} className="inline-flex h-9 shrink-0 items-center rounded-lg bg-emerald-600 px-3.5 text-sm font-medium text-white hover:bg-emerald-500">
          Manage listing
        </Link>
      </header>

      <WorkspaceNav items={navItems} />
      <div>{children}</div>
    </div>
  );
}
