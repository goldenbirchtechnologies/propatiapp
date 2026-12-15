import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import {
  estateListingIds,
  formatDate,
  formatNaira,
  getCachedAgentEstate,
} from '@/lib/agent-workspace';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import {
  RestrictedNotice,
  SectionCard,
  StatLine,
  StatusPill,
  statusTone,
} from '@/components/agent/workspace/workspace-ui';

export const dynamic = 'force-dynamic';

export default async function EstateFinancialsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));

  const { id } = await params;
  const estate = await getCachedAgentEstate(user.id, id);
  if (!estate) return null;

  if (!estate.permissions.can('view_financials')) {
    return (
      <RestrictedNotice message="Financial information is not delegated in your mandate. Ask the property owner to grant View financial information." />
    );
  }

  const listingIds = estateListingIds(estate);
  const transactions = await prisma.transaction.findMany({
    where: {
      OR: [
        ...(listingIds.length ? [{ listingId: { in: listingIds } }] : []),
        ...(estate.propertyId ? [{ propertyId: estate.propertyId }] : []),
      ],
    },
    select: {
      id: true,
      type: true,
      status: true,
      amount: true,
      agentCommission: true,
      description: true,
      createdAt: true,
    },
    orderBy: { createdAt: 'desc' },
    take: 200,
  });

  const settledStatuses = new Set(['released']);
  const settled = transactions
    .filter((transaction) => settledStatuses.has(transaction.status))
    .reduce((total, transaction) => total + Number(transaction.amount), 0);
  const pending = transactions
    .filter((transaction) => !settledStatuses.has(transaction.status))
    .reduce((total, transaction) => total + Number(transaction.amount), 0);
  const agentCommission = transactions.reduce(
    (total, transaction) => total + Number(transaction.agentCommission),
    0,
  );

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <SectionCard
          title="Financial summary"
          description="Property-level transaction information available through your mandate."
        >
          <div className="space-y-1">
            <StatLine label={copyText('common.collected')} value={formatNaira(settled / 100)} />
            <StatLine label="Pending or held" value={formatNaira(pending / 100)} />
            <StatLine label={copyText('workspace.agentCommission')} value={formatNaira(agentCommission / 100)} />
            <StatLine label={copyText('workspace.transactions')} value={transactions.length} />
          </div>
        </SectionCard>

        <SectionCard title={copyText('workspace.recentTransactions')}>
          {transactions.length === 0 ? (
            <p className="text-sm text-zinc-500">
              No financial transactions have been recorded for this property.
            </p>
          ) : (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {transactions.slice(0, 30).map((transaction) => (
                <div
                  key={transaction.id}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {transaction.description || transaction.type.replaceAll('_', ' ')}
                    </p>
                    <p className="text-xs text-zinc-500">
                      {formatDate(transaction.createdAt.toISOString())}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusPill tone={statusTone(transaction.status)}>
                      {transaction.status.replaceAll('_', ' ')}
                    </StatusPill>
                    <span className="text-sm font-semibold tabular-nums text-zinc-900 dark:text-white">
                      {formatNaira(Number(transaction.amount) / 100)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      <SectionCard title="Access scope">
        <div className="space-y-1">
          <StatLine label={copyText('common.estate')} value={estate.name} />
          <StatLine label={copyText('common.owner')} value={estate.owner?.fullName || 'Not provided'} />
          <StatLine
            label="Financial scope"
            value={<StatusPill tone="success">Granted</StatusPill>}
          />
          <StatLine label="Mandate ends" value={formatDate(estate.mandate.effectiveUntil)} />
        </div>
      </SectionCard>
    </div>
  );
}
