import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { getCachedAgentEstate, loadEstateActivity, formatDate } from '@/lib/agent-workspace';
import { SectionCard } from '@/components/agent/workspace/workspace-ui';

export const dynamic = 'force-dynamic';

export default async function EstateActivityPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));
  const { id } = await params;
  const estate = await getCachedAgentEstate(user.id, id);
  if (!estate) return null;

  const activity = await loadEstateActivity(estate, user.id);
  const groups = activity.reduce<Record<string, typeof activity>>((accumulator, item) => {
    const key = formatDate(item.at);
    accumulator[key] = accumulator[key] ?? [];
    accumulator[key].push(item);
    return accumulator;
  }, {});

  return (
    <SectionCard title="Activity history" description="Chronological record of estate activity visible to your mandate.">
      {activity.length === 0 ? (
        <p className="text-sm text-zinc-500">No activity has been recorded for this estate yet.</p>
      ) : (
        <ol className="space-y-6">
          {Object.entries(groups).map(([date, items]) => (
            <li key={date}>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">{date}</p>
              <ul className="space-y-3 border-l border-zinc-200 pl-4 dark:border-zinc-800">
                {items.map((item) => (
                  <li key={item.id} className="relative">
                    <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-emerald-500" />
                    <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{item.title}</p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">{item.description}</p>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </SectionCard>
  );
}
