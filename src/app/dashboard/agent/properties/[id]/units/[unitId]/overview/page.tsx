import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import {
  getCachedAgentEstate,
  loadEstateActivity,
  unitById,
  formatDate,
  formatNaira,
} from '@/lib/agent-workspace';
import { prisma } from '@/lib/prisma';
import styles from '@/components/agent/workspace/agent.module.css';
import {
  ActivityList,
  InfoGrid,
  ReadOnlyNotice,
  RestrictedNotice,
  SectionCard,
  StatLine,
  StatusPill,
  statusTone,
} from '@/components/agent/workspace/workspace-ui';

export const dynamic = 'force-dynamic';

export default async function UnitOverviewPage({
  params,
}: {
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
  if (!unit) return null;

  const photos =
    unit.kind === 'space'
      ? await prisma.spacePhoto.findMany({ where: { spaceId: unit.id }, orderBy: { sortOrder: 'asc' } })
      : await prisma.unitImage.findMany({ where: { unitId: unit.id }, orderBy: { sortOrder: 'asc' } });
  const activity = await loadEstateActivity(estate, user.id, unit.id);
  const canManage = unit.managed && estate.permissions.can('manage_units');
  const canSeeTenant = unit.managed && estate.permissions.can('manage_tenancy');
  const base = `/dashboard/agent/properties/${estate.id}/units/${unit.id}`;

  return (
    <>
      {!unit.managed && (
        <RestrictedNotice message="This unit falls outside your mandate. You can review its details, but management actions are disabled." />
      )}
      {unit.managed && !canManage && (
        <ReadOnlyNotice message="You can view this unit. The owner controls rent and availability." />
      )}
      <div className={styles.columns}>
        <div className={styles.stack}>
          <SectionCard title={copyText('sections.unitDetails')}>
            <InfoGrid
              items={[
                { label: 'Reference', value: unit.ref },
                ...(unit.name !== unit.ref ? [{ label: 'Name', value: unit.name }] : []),
                { label: 'Type', value: unit.type.replaceAll('_', ' ') },
                ...(unit.category !== unit.type
                  ? [{ label: 'Category', value: unit.category.replaceAll('_', ' ') }]
                  : []),
                {
                  label: 'Property',
                  value: (
                    <Link href={`/dashboard/agent/properties/${estate.id}/overview`}>{estate.name}</Link>
                  ),
                },
                { label: 'Floor', value: unit.floor },
                { label: 'Size', value: unit.sizeSqm ? `${unit.sizeSqm} m²` : null },
                ...(unit.bedrooms != null ? [{ label: 'Bedrooms', value: unit.bedrooms }] : []),
                ...(unit.bathrooms != null ? [{ label: 'Bathrooms', value: unit.bathrooms }] : []),
                {
                  label: 'Rent',
                  value:
                    unit.rent > 0
                      ? `${formatNaira(unit.rent)}${unit.pricePeriod ? ' / ' + unit.pricePeriod : ''}`
                      : null,
                },
              ]}
            />
            {unit.description && (
              <div className="mt-5 border-t border-zinc-100 pt-4 dark:border-zinc-800/70">
                <p className="text-[11px] font-medium text-zinc-500">{copyText('common.description')}</p>
                <p className="mt-1 whitespace-pre-line text-sm text-zinc-700 dark:text-zinc-300">
                  {unit.description}
                </p>
              </div>
            )}
            {unit.amenities.length > 0 && (
              <div className="mt-5 border-t border-zinc-100 pt-4 dark:border-zinc-800/70">
                <p className="text-[11px] font-medium text-zinc-500">{copyText('discovery.features')}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {unit.amenities.map((amenity) => (
                    <span
                      key={amenity}
                      className="rounded-md bg-zinc-100 px-2 py-1 text-xs text-zinc-600 dark:bg-zinc-900 dark:text-zinc-300"
                    >
                      {amenity.replaceAll('_', ' ')}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </SectionCard>

          {photos.length > 0 && (
            <SectionCard
              title={copyText('workflow.photos')}
              description={`${photos.length} ${photos.length === 1 ? 'photo' : 'photos'}.`}
            >
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {photos.map((photo) => (
                  <img
                    key={photo.id}
                    src={photo.url}
                    alt={unit.ref}
                    className="aspect-square w-full rounded-lg object-cover"
                  />
                ))}
              </div>
            </SectionCard>
          )}

          <SectionCard
            title={copyText('workspace.recentActivity')}
            action={
              <Link href={`${base}/activity`} className={styles.jump}>
                {copyText('common.viewAll')}
              </Link>
            }
          >
            <ActivityList events={activity.slice(0, 5)} />
          </SectionCard>
        </div>
        <aside className={styles.stack}>
          <SectionCard title="Unit status">
            <StatLine
              label={copyText('navigation.availability')}
              value={
                <StatusPill tone={statusTone(unit.status)}>
                  {unit.status.replaceAll('_', ' ')}
                </StatusPill>
              }
            />
            <StatLine
              label={copyText('common.listing')}
              value={
                <StatusPill
                  tone={unit.isListed ? 'success' : unit.listingStatus ? 'warning' : 'neutral'}
                >
                  {unit.isListed ? copyText('common.listed') : (unit.listingStatus?.replaceAll('_', ' ') ?? copyText('common.notListed'))}
                </StatusPill>
              }
            />
            <StatLine
              label="Unit access"
              value={!unit.managed ? 'Restricted' : canManage ? 'Manage' : 'View only'}
            />
          </SectionCard>

          <SectionCard title="Tenant & lease">
            {!canSeeTenant ? (
              <p className="text-sm text-zinc-500">
                Your mandate does not include tenant or lease details for this unit.
              </p>
            ) : unit.tenant ? (
              <div className="space-y-1">
                <StatLine label={copyText('navigation.tenant')} value={unit.tenant.fullName || unit.tenant.email} />
                <StatLine label={copyText('common.contact')} value={unit.tenant.phone || unit.tenant.email} />
                <StatLine label="Lease starts" value={formatDate(unit.leaseStartDate)} />
                <StatLine label="Lease ends" value={formatDate(unit.leaseEndDate)} />
                <Link
                  href={`${base}/tenancy`}
                  className="mt-3 inline-flex text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-300"
                >
                  Open tenancy
                </Link>
              </div>
            ) : (
              <p className="text-sm text-zinc-500">This unit has no current tenant on record.</p>
            )}
          </SectionCard>
        </aside>
      </div>
    </>
  );
}
