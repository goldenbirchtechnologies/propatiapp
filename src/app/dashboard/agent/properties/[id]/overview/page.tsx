import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  ArrowRight,
  CalendarClock,
  Check,
  DoorOpen,
  House,
  LayoutGrid,
  PieChart,
  Users,
} from 'lucide-react';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import {
  getCachedAgentEstate,
  loadEstateActivity,
  formatDate,
  formatNaira,
} from '@/lib/agent-workspace';
import styles from '@/components/agent/workspace/agent.module.css';
import {
  ActivityList,
  MetricBand,
  InfoGrid,
  ReadOnlyNotice,
  SectionCard,
  StatLine,
  StatusPill,
  statusTone,
} from '@/components/agent/workspace/workspace-ui';

export const dynamic = 'force-dynamic';

export default async function EstateOverviewPage({ params }: { params: Promise<{ id: string }> }) {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));
  const { id } = await params;
  const estate = await getCachedAgentEstate(user.id, id);
  if (!estate) return null;

  const activity = await loadEstateActivity(estate, user.id);
  const base = `/dashboard/agent/properties/${estate.id}`;
  const can = (capability: Parameters<typeof estate.permissions.can>[0]) =>
    estate.permissions.can(capability);

  return (
    <>
      <MetricBand
        items={[
          { label: 'Total units', value: estate.stats.totalUnits, icon: House },
          { label: 'Occupied', value: estate.stats.occupiedUnits, icon: Users },
          { label: 'Vacant', value: estate.stats.vacantUnits, icon: DoorOpen },
          { label: 'Occupancy', value: `${estate.stats.occupancyRate}%`, icon: PieChart },
          { label: 'Active listings', value: estate.stats.activeListings, icon: LayoutGrid },
          { label: 'Pending visits', value: estate.stats.pendingInspections, icon: CalendarClock },
        ]}
      />
      {estate.permissions.capabilities.length <= 1 && (
        <ReadOnlyNotice message="You have view-only access. Ask the owner to extend your mandate to manage this property." />
      )}
      <div className={styles.columns}>
        <div className={styles.stack}>
          <SectionCard
            title={copyText('common.propertyDetails')}
            action={
              <Link href={`${base}/information`} className={styles.jump}>
                {can('edit_property') ? copyText('workflow.edit') : copyText('discovery.allDetails')} <ArrowRight size={14} />
              </Link>
            }
          >
            <InfoGrid
              items={[
                {
                  label: 'Category',
                  value: <span className="capitalize">{estate.category.replaceAll('_', ' ')}</span>,
                },
                {
                  label: 'Type',
                  value: (estate.subtype ?? estate.listingType ?? '').replaceAll('_', ' '),
                },
                {
                  label: 'Verification',
                  value: (
                    <StatusPill tone={statusTone(estate.verificationStatus)}>
                      {estate.verificationStatus.replaceAll('_', ' ')}
                    </StatusPill>
                  ),
                },
                { label: 'Address', value: estate.address },
                { label: 'City / area', value: estate.city ?? estate.area },
                { label: 'State', value: estate.state },
                { label: 'Listed price', value: formatNaira(estate.listings[0]?.price ?? 0) },
                { label: 'Marketplace views', value: estate.viewsCount },
                { label: 'Registered', value: formatDate(estate.createdAt) },
              ]}
            />
            {estate.description && (
              <div className="mt-5 border-t border-zinc-100 pt-4 dark:border-zinc-800/70">
                <p className="text-[11px] font-medium text-zinc-500">{copyText('common.description')}</p>
                <p className="mt-1 whitespace-pre-line text-sm text-zinc-700 dark:text-zinc-300">
                  {estate.description}
                </p>
              </div>
            )}
          </SectionCard>

          <SectionCard
            title={copyText('workspace.recentActivity')}
            action={
              <Link href={`${base}/activity`} className={styles.jump}>
                {copyText('common.viewAll')} <ArrowRight size={14} />
              </Link>
            }
          >
            <ActivityList events={activity.slice(0, 6)} />
          </SectionCard>
          <div className={styles.actions}>
            {can('manage_inspections') && (
              <Link href={`${base}/inspections`} className={styles.secondary}>
                <CalendarClock size={16} /> {copyText('common.scheduleInspection')}
              </Link>
            )}
            {can('contact_owner') && (
              <Link href={`${base}/owner`} className={styles.secondary}>
                {copyText('operations.contactOwner')}
              </Link>
            )}
            {can('view_financials') && (
              <Link href={`${base}/financials`} className={styles.secondary}>
                View financials
              </Link>
            )}
          </div>
        </div>
        <aside className={styles.stack}>
          <SectionCard
            title="Owner & mandate"
            action={
              <Link href={`${base}/mandate`} className={styles.jump}>
                View mandate <ArrowRight size={14} />
              </Link>
            }
          >
            <StatLine
              label={copyText('common.owner')}
              value={estate.owner?.fullName || estate.owner?.email || 'Not provided'}
            />
            <StatLine
              label={copyText('operations.mandate')}
              value={
                estate.mandate.type === 'direct'
                  ? 'Direct listing'
                  : estate.mandate.type === 'exclusive'
                    ? 'Exclusive'
                    : 'Co-brokered'
              }
            />
            <StatLine
              label={copyText('common.status')}
              value={
                <StatusPill tone={statusTone(estate.mandate.status)}>{estate.mandate.status}</StatusPill>
              }
            />
            <StatLine label="Starts" value={formatDate(estate.mandate.effectiveFrom)} />
            <StatLine label={copyText('common.expires')} value={formatDate(estate.mandate.effectiveUntil)} />
          </SectionCard>
          <SectionCard title={`Your permissions (${estate.permissions.capabilities.length})`}>
            <ul className="space-y-2.5">
              {estate.permissions.labels.map((label) => (
                <li key={label} className="flex items-center gap-2.5 text-[13px]">
                  <Check className="text-[var(--action)]" size={16} />
                  {label}
                </li>
              ))}
            </ul>
          </SectionCard>
        </aside>
      </div>
    </>
  );
}
