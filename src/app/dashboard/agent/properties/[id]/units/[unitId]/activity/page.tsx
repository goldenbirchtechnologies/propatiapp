import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { getCachedAgentEstate, loadEstateActivity, unitById, formatDate } from '@/lib/agent-workspace';
import { SectionCard } from '@/components/agent/workspace/workspace-ui';

export const dynamic = 'force-dynamic';

export default async function UnitActivityPage({ params }: { params: Promise<{ id: string; unitId: string }> }) {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));
  const { id, unitId } = await params;
  const estate = await getCachedAgentEstate(user.id, id);
  if (!estate) return null;
  const unit = unitById(estate, unitId);
  if (!unit) return null;

  const activity = await loadEstateActivity(estate, user.id, unit.kind === 'unit' ? unit.id : undefined);

  return (
    <SectionCard title={copyText('operations.unitActivity')} description="Recorded events relevant to this unit and its estate.">
      {activity.length === 0 ? (
        <p className="text-sm text-zinc-500">No activity has been recorded yet.</p>
      ) : (
        <ol className="space-y-3 border-l border-zinc-200 pl-4 dark:border-zinc-800">
          {activity.map((item) => (
            <li key={item.id} className="relative">
              <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-emerald-500" />
              <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{item.title}</p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">{item.description}</p>
              <p className="text-[11px] text-zinc-400">{formatDate(item.at)}</p>
            </li>
          ))}
        </ol>
      )}
    </SectionCard>
  );
}
