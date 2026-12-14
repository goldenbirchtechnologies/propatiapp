import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { getCachedAgentEstate } from '@/lib/agent-workspace';
import { DoorOpen, House, ListChecks, ListX, Lock, Users } from 'lucide-react';
import styles from '@/components/agent/workspace/agent.module.css';
import { ReadOnlyNotice, MetricBand } from '@/components/agent/workspace/workspace-ui';
import EstateUnitsTable from './EstateUnitsTable';

export const dynamic = 'force-dynamic';

export default async function EstateUnitsPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));
  const { id } = await params;
  const estate = await getCachedAgentEstate(user.id, id);
  if (!estate) return null;

  const { stats } = estate;

  return (
    <>
      <MetricBand
        items={[
          { label: 'Total units', value: stats.totalUnits, icon: House },
          { label: 'Occupied', value: stats.occupiedUnits, icon: Users },
          { label: 'Vacant', value: stats.vacantUnits, icon: DoorOpen },
          { label: 'Listed', value: stats.listedUnits, icon: ListChecks },
          { label: 'Unlisted', value: stats.unlistedUnits, icon: ListX },
          {
            label: 'Restricted',
            value: estate.units.filter((unit) => !unit.managed).length,
            icon: Lock,
          },
        ]}
      />
      {!estate.permissions.can('manage_units') && (
        <ReadOnlyNotice message="You can view these units. The owner controls rent and availability." />
      )}
      {estate.units.length === 0 ? (
        <div className={styles.panel}>
          <div className={styles.empty}>
            <House />
            No units registered yet.
          </div>
        </div>
      ) : (
        <EstateUnitsTable
          estateId={estate.id}
          canManage={estate.permissions.can('manage_units')}
          units={estate.units.map(
            ({
              id,
              ref,
              name,
              type,
              occupancy,
              isListed,
              listingStatus,
              managed,
              floor,
              rent,
              pricePeriod,
              photo,
            }) => ({
              id,
              ref,
              name,
              type,
              occupancy,
              isListed,
              listingStatus,
              managed,
              floor,
              rent,
              pricePeriod,
              photo,
            })
          )}
        />
      )}
    </>
  );
}
