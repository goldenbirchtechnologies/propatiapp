import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { getCachedAgentEstate } from '@/lib/agent-workspace';
import { ReadOnlyNotice, SectionCard } from '@/components/agent/workspace/workspace-ui';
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
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {[
          { label: 'Total units', value: stats.totalUnits },
          { label: 'Occupied', value: stats.occupiedUnits },
          { label: 'Vacant', value: stats.vacantUnits },
          { label: 'Listed', value: stats.listedUnits },
          { label: 'Unlisted', value: stats.unlistedUnits },
          { label: 'Restricted', value: estate.units.filter((unit) => !unit.managed).length },
        ].map((item) => (
          <div key={item.label} className="rounded-lg border border-zinc-200 bg-white px-4 py-3 dark:border-[#27272a] dark:bg-[#121214]">
            <p className="text-[11px] uppercase tracking-wide text-zinc-500">{item.label}</p>
            <p className="mt-1 text-xl font-bold text-zinc-900 dark:text-white">{item.value}</p>
          </div>
        ))}
      </div>

      {!estate.permissions.can('manage_units') && (
        <ReadOnlyNotice message="Your mandate allows you to view units but not to change their status, pricing or listing state." />
      )}

      <SectionCard title="Units" description="Open a unit workspace to manage its listing, inspections, applicants, tenancy and documents.">
        {estate.units.length === 0 ? (
          <p className="text-sm text-zinc-500">No units have been registered on this estate yet.</p>
        ) : (
          <EstateUnitsTable estateId={estate.id} units={estate.units} />
        )}
      </SectionCard>
    </div>
  );
}
