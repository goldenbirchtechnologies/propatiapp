import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { CalendarPlus, MessageSquare, UserRound } from 'lucide-react';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { estateListingIds, getCachedAgentEstate } from '@/lib/agent-workspace';
import { prisma } from '@/lib/prisma';
import { RestrictedNotice, SectionCard } from '@/components/agent/workspace/workspace-ui';

export const dynamic = 'force-dynamic';

export default async function EstateLeadsPage({ params }: { params: Promise<{ id: string }> }) {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));

  const { id } = await params;
  const estate = await getCachedAgentEstate(user.id, id);
  if (!estate) return null;

  if (!estate.permissions.can('view_inquiries')) {
    return <RestrictedNotice message="Lead and inquiry access is not included in your mandate for this property." />;
  }

  const listingIds = estateListingIds(estate);
  const leads = listingIds.length > 0
    ? await prisma.agentLead.findMany({
        where: { agentId: user.id, listingId: { in: listingIds } },
        include: { listing: { select: { title: true } } },
        orderBy: { updatedAt: 'desc' },
        take: 100,
      })
    : [];

  return (
    <SectionCard
      title="Leads and inquiries"
      description={`${leads.length} ${leads.length === 1 ? 'lead is' : 'leads are'} linked to this property.`}
    >
      {leads.length === 0 ? (
        <div className="rounded-lg border border-dashed border-zinc-200 px-4 py-10 text-center dark:border-zinc-700">
          <MessageSquare className="mx-auto h-8 w-8 text-zinc-400" />
          <p className="mt-2 text-sm font-medium text-zinc-900 dark:text-white">No inquiries yet</p>
          <p className="mt-1 text-xs text-zinc-500">Marketplace inquiries and manually captured prospects will appear here.</p>
        </div>
      ) : (
        <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
          {leads.map((lead) => (
            <div key={lead.id} className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                <UserRound className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-zinc-900 dark:text-white">{lead.name}</p>
                <p className="mt-0.5 truncate text-xs text-zinc-500">
                  {lead.email || lead.phone || copyText('operations.noContactDetail')} · {lead.listing?.title || 'Unlinked listing'}
                </p>
              </div>
              <span className="w-fit rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium capitalize text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                {lead.stage}
              </span>
              <Link
                href={`/dashboard/agent/schedule?leadId=${lead.id}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900"
              >
                <CalendarPlus className="h-3.5 w-3.5" /> {copyText('workspace.schedule')}
              </Link>
            </div>
          ))}
        </div>
      )}
    </SectionCard>
  );
}
