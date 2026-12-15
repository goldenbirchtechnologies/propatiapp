import { getTranslations, getLocale } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { getCachedAgentEstate, loadEstateInspections, unitById } from '@/lib/agent-workspace';
import { ReadOnlyNotice, SectionCard, StatusPill, statusTone } from '@/components/agent/workspace/workspace-ui';
import { ScheduleInspection } from '@/components/agent/workspace/schedule-inspection';

export const dynamic = 'force-dynamic';

export default async function UnitInspectionsPage({ params }: { params: Promise<{ id: string; unitId: string }> }) {
  const copyText = await getTranslations();
  const regionTag = await getLocale() + '-NG';

  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));
  const { id, unitId } = await params;
  const estate = await getCachedAgentEstate(user.id, id);
  if (!estate) return null;
  const unit = unitById(estate, unitId);
  if (!unit) return null;

  const { viewings } = await loadEstateInspections(estate, user.id, unit.kind === 'unit' ? unit.id : undefined);
  const primaryListingId = unit.listingId ?? estate.listingId ?? estate.listings[0]?.id ?? null;
  const canSchedule = estate.permissions.can('manage_inspections') && unit.managed;
  const relevant = unit.kind === 'unit' ? viewings : viewings;

  return (
    <div className="space-y-4">
      {!unit.managed && <ReadOnlyNotice message="This unit is outside your mandate scope. Scheduling is disabled for it." />}
      {unit.managed && !estate.permissions.can('manage_inspections') && (
        <ReadOnlyNotice message="Scheduling inspections is not included in your mandate." />
      )}

      <SectionCard
        title="Inspections & viewings"
        description={unit.kind === 'unit' ? 'Viewings recorded against this unit.' : 'Viewings recorded at the property. Unit-level scheduling requires a marketplace unit record.'}
        action={canSchedule ? (
          <ScheduleInspection
            listingId={primaryListingId ?? ''}
            unitId={unit.kind === 'unit' ? unit.id : undefined}
            defaultTitle={`${unit.ref} inspection`}
            defaultLocation={`${estate.address}, ${estate.state}`}
            disabledReason={primaryListingId ? undefined : 'This unit has no marketplace listing to attach an inspection to.'}
          />
        ) : undefined}
      >
        {relevant.length === 0 ? (
          <p className="text-sm text-zinc-500">No viewings have been recorded.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-[11px] text-zinc-500 dark:border-[#27272a]">
                  <th className="px-2 py-2 font-medium">{copyText('workflow.viewing')}</th>
                  <th className="px-2 py-2 font-medium">When</th>
                  <th className="px-2 py-2 font-medium">Lead</th>
                  <th className="px-2 py-2 font-medium">Meeting</th>
                  <th className="px-2 py-2 font-medium">{copyText('common.status')}</th>
                </tr>
              </thead>
              <tbody>
                {relevant.map((viewing) => (
                  <tr key={viewing.id} className="border-b border-zinc-100 last:border-0 dark:border-zinc-800/60">
                    <td className="px-2 py-3 font-medium text-zinc-900 dark:text-zinc-100">{viewing.title ?? copyText('workflow.viewing')}</td>
                    <td className="px-2 py-3 text-zinc-600 dark:text-zinc-300">{new Date(viewing.startAt).toLocaleString(regionTag)}</td>
                    <td className="px-2 py-3 text-zinc-600 dark:text-zinc-300">{viewing.lead?.name ?? '—'}</td>
                    <td className="px-2 py-3 capitalize text-zinc-600 dark:text-zinc-300">{viewing.meetingType}</td>
                    <td className="px-2 py-3"><StatusPill tone={statusTone(viewing.status)}>{viewing.status.replaceAll('_', ' ')}</StatusPill></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
