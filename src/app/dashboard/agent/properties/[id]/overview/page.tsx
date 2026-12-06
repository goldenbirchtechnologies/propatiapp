import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Building2, CalendarClock, Home, LayoutGrid, Users } from 'lucide-react';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { getCachedAgentEstate, loadEstateActivity, formatDate, formatNaira } from '@/lib/agent-workspace';
import { InfoGrid, ReadOnlyNotice, SectionCard, StatLine, StatusPill, statusTone } from '@/components/agent/workspace/workspace-ui';

export const dynamic = 'force-dynamic';

export default async function EstateOverviewPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));
  const { id } = await params;
  const estate = await getCachedAgentEstate(user.id, id);
  if (!estate) return null;

  const activity = await loadEstateActivity(estate, user.id);
  const base = `/dashboard/agent/properties/${estate.id}`;
  const can = (capability: Parameters<typeof estate.permissions.can>[0]) => estate.permissions.can(capability);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        {[
          { label: 'Units', value: estate.stats.totalUnits, icon: Home },
          { label: 'Occupied', value: estate.stats.occupiedUnits, icon: Users },
          { label: 'Vacant', value: estate.stats.vacantUnits, icon: Home },
          { label: 'Occupancy', value: `${estate.stats.occupancyRate}%`, icon: Users },
          { label: 'Active listings', value: estate.stats.activeListings, icon: LayoutGrid },
          { label: 'Pending inspections', value: estate.stats.pendingInspections, icon: CalendarClock },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-[#27272a] dark:bg-[#121214]">
            <div className="flex items-center justify-between">
              <p className="text-[11px] text-zinc-500">{item.label}</p>
              <item.icon className="h-4 w-4 text-emerald-600/70" />
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">{item.value}</p>
          </div>
        ))}
      </div>

      {estate.permissions.capabilities.length <= 1 && (
        <ReadOnlyNotice message="Your mandate grants view-only access to this property. Ask the owner to extend your permissions if you need to manage units, listings or tenancies." />
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <SectionCard title="Estate profile" description="Registered identity and location for this property.">
            <InfoGrid items={[
              { label: 'Category', value: estate.category.replaceAll('_', ' ') },
              { label: 'Type', value: (estate.subtype ?? estate.listingType ?? '').replaceAll('_', ' ') },
              { label: 'Verification', value: <StatusPill tone={statusTone(estate.verificationStatus)}>{estate.verificationStatus.replaceAll('_', ' ')}</StatusPill> },
              { label: 'Address', value: estate.address },
              { label: 'City / area', value: estate.city ?? estate.area },
              { label: 'State', value: estate.state },
              { label: 'Listed price', value: formatNaira(estate.listings[0]?.price ?? 0) },
              { label: 'Marketplace views', value: estate.viewsCount },
              { label: 'Registered', value: formatDate(estate.createdAt) },
            ]} />
            {estate.description && (
              <div className="mt-5 border-t border-zinc-100 pt-4 dark:border-zinc-800/70">
                <p className="text-[11px] font-medium text-zinc-500">Description</p>
                <p className="mt-1 whitespace-pre-line text-sm text-zinc-700 dark:text-zinc-300">{estate.description}</p>
              </div>
            )}
          </SectionCard>

          <SectionCard
            title="Recent activity"
            description="Recorded events for this estate."
            action={<Link href={`${base}/activity`} className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-300">View all</Link>}
          >
            {activity.length === 0 ? (
              <p className="text-sm text-zinc-500">No activity has been recorded for this estate yet.</p>
            ) : (
              <ol className="space-y-3">
                {activity.slice(0, 6).map((item) => (
                  <li key={item.id} className="flex gap-3">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                    <div>
                      <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{item.title}</p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">{item.description}</p>
                      <p className="text-[11px] text-zinc-400">{formatDate(item.at)}</p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </SectionCard>
        </div>

        <div className="space-y-4">
          <SectionCard title="Owner & mandate">
            <div className="space-y-1">
              <StatLine label="Owner" value={estate.owner?.fullName || estate.owner?.email || 'Not provided'} />
              <StatLine label="Mandate" value={estate.mandate.type === 'direct' ? 'Direct listing' : estate.mandate.type === 'exclusive' ? 'Exclusive' : 'Co-brokered'} />
              <StatLine label="Status" value={<StatusPill tone={statusTone(estate.mandate.status)}>{estate.mandate.status}</StatusPill>} />
              <StatLine label="Starts" value={formatDate(estate.mandate.effectiveFrom)} />
              <StatLine label="Expires" value={formatDate(estate.mandate.effectiveUntil)} />
              <StatLine label="Permissions" value={estate.permissions.capabilities.length} />
            </div>
            <Link href={`${base}/mandate`} className="mt-4 inline-flex text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-300">
              View mandate & permissions
            </Link>
          </SectionCard>

          <SectionCard title="Your responsibilities" description="Derived from the granted mandate.">
            <div className="flex flex-wrap gap-1.5">
              {estate.permissions.labels.map((label) => (
                <span key={label} className="rounded-md bg-zinc-100 px-2 py-1 text-xs text-zinc-600 dark:bg-zinc-900 dark:text-zinc-300">{label}</span>
              ))}
            </div>
          </SectionCard>

          <SectionCard title="Quick actions">
            <div className="flex flex-col gap-2">
              <Link href={`${base}/units`} className="inline-flex h-9 items-center justify-center rounded-lg bg-emerald-600 px-3 text-sm font-medium text-white hover:bg-emerald-500">
                <Building2 className="mr-2 h-4 w-4" /> {can('manage_units') ? 'Manage units' : 'View units'}
              </Link>
              {can('manage_inspections') && (
                <Link href={`${base}/inspections`} className="inline-flex h-9 items-center justify-center rounded-lg border border-zinc-200 px-3 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-[#27272a] dark:text-zinc-200 dark:hover:bg-zinc-900">
                  Schedule inspection
                </Link>
              )}
              {can('contact_owner') && (
                <Link href={`${base}/owner`} className="inline-flex h-9 items-center justify-center rounded-lg border border-zinc-200 px-3 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-[#27272a] dark:text-zinc-200 dark:hover:bg-zinc-900">
                  Contact owner
                </Link>
              )}
              {can('view_analytics') && (
                <Link href={`${base}/activity`} className="inline-flex h-9 items-center justify-center rounded-lg border border-zinc-200 px-3 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-[#27272a] dark:text-zinc-200 dark:hover:bg-zinc-900">
                  Activity history
                </Link>
              )}
              {can('view_financials') && (
                <Link href={`${base}/financials`} className="inline-flex h-9 items-center justify-center rounded-lg border border-zinc-200 px-3 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-[#27272a] dark:text-zinc-200 dark:hover:bg-zinc-900">
                  Financial information
                </Link>
              )}
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
