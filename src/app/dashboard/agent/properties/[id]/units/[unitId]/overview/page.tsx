import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { getCachedAgentEstate, loadEstateActivity, unitById, formatDate, formatNaira } from '@/lib/agent-workspace';
import { prisma } from '@/lib/prisma';
import { InfoGrid, ReadOnlyNotice, RestrictedNotice, SectionCard, StatLine, StatusPill, statusTone } from '@/components/agent/workspace/workspace-ui';

export const dynamic = 'force-dynamic';

export default async function UnitOverviewPage({ params }: { params: Promise<{ id: string; unitId: string }> }) {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));
  const { id, unitId } = await params;
  const estate = await getCachedAgentEstate(user.id, id);
  if (!estate) return null;
  const unit = unitById(estate, unitId);
  if (!unit) return null;

  const photos = unit.kind === 'space'
    ? await prisma.spacePhoto.findMany({ where: { spaceId: unit.id }, orderBy: { sortOrder: 'asc' } })
    : await prisma.unitImage.findMany({ where: { unitId: unit.id }, orderBy: { sortOrder: 'asc' } });
  const activity = await loadEstateActivity(estate, user.id, unit.id);
  const canSeeTenant = estate.permissions.can('manage_tenancy');
  const base = `/dashboard/agent/properties/${estate.id}/units/${unit.id}`;

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        {!unit.managed && <RestrictedNotice message="This unit is outside the unit scope your mandate covers. You can review it, but management actions are disabled." />}
        {unit.managed && !estate.permissions.can('manage_units') && <ReadOnlyNotice message="Your mandate allows unit visibility only; status, pricing and listing changes are handled by the owner." />}

        <SectionCard title="Unit summary">
          <InfoGrid items={[
            { label: 'Unit reference', value: unit.ref },
            { label: 'Name', value: unit.name },
            { label: 'Type', value: unit.type.replaceAll('_', ' ') },
            { label: 'Category', value: unit.category.replaceAll('_', ' ') },
            { label: 'Floor', value: unit.floor },
            { label: 'Bedrooms', value: unit.bedrooms ?? 'Not provided' },
            { label: 'Bathrooms', value: unit.bathrooms ?? 'Not provided' },
            { label: 'Size', value: unit.sizeSqm ? `${unit.sizeSqm} sqm` : 'Not provided' },
            { label: 'Rent', value: `${formatNaira(unit.rent)}${unit.pricePeriod ? ` /${unit.pricePeriod}` : ''}` },
          ]} />
          {unit.description && (
            <div className="mt-5 border-t border-zinc-100 pt-4 dark:border-zinc-800/70">
              <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">Description</p>
              <p className="mt-1 whitespace-pre-line text-sm text-zinc-700 dark:text-zinc-300">{unit.description}</p>
            </div>
          )}
          {unit.amenities.length > 0 && (
            <div className="mt-5 border-t border-zinc-100 pt-4 dark:border-zinc-800/70">
              <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">Features</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {unit.amenities.map((amenity) => (
                  <span key={amenity} className="rounded-md bg-zinc-100 px-2 py-1 text-xs text-zinc-600 dark:bg-zinc-900 dark:text-zinc-300">{amenity.replaceAll('_', ' ')}</span>
                ))}
              </div>
            </div>
          )}
        </SectionCard>

        {photos.length > 0 && (
          <SectionCard title="Photos" description={`${photos.length} ${photos.length === 1 ? 'photo' : 'photos'}.`}>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {photos.map((photo) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={photo.id} src={photo.url} alt={unit.ref} className="aspect-square w-full rounded-lg object-cover" />
              ))}
            </div>
          </SectionCard>
        )}

        <SectionCard title="Recent activity" action={<Link href={`${base}/activity`} className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-300">View all</Link>}>
          {activity.length === 0 ? (
            <p className="text-sm text-zinc-500">No activity has been recorded for this unit yet.</p>
          ) : (
            <ul className="space-y-3">
              {activity.slice(0, 5).map((item) => (
                <li key={item.id} className="flex gap-3">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                  <div>
                    <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{item.title}</p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">{item.description}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      <div className="space-y-4">
        <SectionCard title="Status">
          <div className="space-y-1">
            <StatLine label="Occupancy" value={<StatusPill tone={unit.occupancy === 'OCCUPIED' ? 'success' : 'info'}>{unit.occupancy.toLowerCase()}</StatusPill>} />
            <StatLine label="Unit status" value={<StatusPill tone={statusTone(unit.status)}>{unit.status.replaceAll('_', ' ')}</StatusPill>} />
            <StatLine label="Listing" value={<StatusPill tone={unit.isListed ? 'success' : unit.listingStatus ? 'warning' : 'neutral'}>{unit.isListed ? 'listed' : unit.listingStatus?.replaceAll('_', ' ') ?? 'not listed'}</StatusPill>} />
            <StatLine label="Access" value={unit.managed ? 'Manageable' : 'Restricted'} />
          </div>
        </SectionCard>

        <SectionCard title="Tenant & lease">
          {!canSeeTenant ? (
            <p className="text-sm text-zinc-500">Tenant and lease information is not delegated in your mandate.</p>
          ) : unit.tenant ? (
            <div className="space-y-1">
              <StatLine label="Tenant" value={unit.tenant.fullName || unit.tenant.email} />
              <StatLine label="Contact" value={unit.tenant.phone || unit.tenant.email} />
              <StatLine label="Lease starts" value={formatDate(unit.leaseStartDate)} />
              <StatLine label="Lease ends" value={formatDate(unit.leaseEndDate)} />
              <Link href={`${base}/tenancy`} className="mt-3 inline-flex text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-300">Open tenancy</Link>
            </div>
          ) : (
            <p className="text-sm text-zinc-500">This unit has no current tenant on record.</p>
          )}
        </SectionCard>

        <SectionCard title="Quick actions">
          <div className="flex flex-col gap-2">
            <Link href={`${base}/listing`} className="inline-flex h-9 items-center justify-center rounded-lg bg-emerald-600 px-3 text-sm font-medium text-white hover:bg-emerald-500">Listing management</Link>
            <Link href={`${base}/inspections`} className="inline-flex h-9 items-center justify-center rounded-lg border border-zinc-200 px-3 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-[#27272a] dark:text-zinc-200 dark:hover:bg-zinc-900">Inspections &amp; viewings</Link>
            {canSeeTenant && (
              <Link href={`${base}/tenancy`} className="inline-flex h-9 items-center justify-center rounded-lg border border-zinc-200 px-3 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-[#27272a] dark:text-zinc-200 dark:hover:bg-zinc-900">Tenant &amp; lease</Link>
            )}
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
