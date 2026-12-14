import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { AGENT_NAVIGATION } from '@/lib/navigation';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { loadAgentPortfolio } from '@/lib/agent-workspace';
import { parseKoboToNaira } from '@/lib/utils';
import { prisma } from '@/lib/prisma';
import AgentDashboardClient, {
  type AgentDealRow,
  type AgentPipelineSegment,
  type AgentScheduleItem,
} from './AgentDashboardClient';

const ACTIVE_AGREEMENT_STATUSES = [
  'pending_landlord',
  'pending_tenant',
  'tenant_signed',
  'landlord_signed',
  'fully_signed',
] as const;

export default async function AgentDashboardPage() {
  const user = await getCurrentUserWithProfile();
  if (!user) {
    redirect('/sign-in');
  }
  if (user.role !== 'agent') {
    redirect(getRoleRedirectPath(user.role));
  }

  const displayName = user.fullName || 'User';

  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const prevMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const monthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));

  const [
    properties,
    activeAgreements,
    totalAgreements,
    pendingInvites,
    enquiries,
    clientCount,
    agreements,
    transactions,
    verifications,
    viewings,
    activeMarketingListings,
    newLeads,
    upcomingViewings,
  ] = await Promise.all([
    loadAgentPortfolio(user.id),
    prisma.agreement.findMany({
      where: { agentId: user.id, status: { in: [...ACTIVE_AGREEMENT_STATUSES] } },
      select: {
        rentAmount: true,
        listing: { select: { price: true, listingType: true, propertyType: true } },
      },
    }),
    prisma.agreement.count({ where: { agentId: user.id } }),
    prisma.agentInvite.count({ where: { email: user.email, status: 'pending' } }),
    prisma.conversation.count({ where: { agentId: user.id } }),
    prisma.agreement.count({
      where: { agentId: user.id, status: { not: 'draft' } },
    }),
    prisma.agreement.findMany({
      where: { agentId: user.id },
      select: {
        id: true,
        rentAmount: true,
        rentPeriod: true,
        updatedAt: true,
        createdAt: true,
        status: true,
        listing: {
          select: {
            title: true,
            price: true,
            pricePeriod: true,
            images: { where: { isCover: true }, take: 1, select: { url: true } },
          },
        },
        tenant: { select: { id: true, fullName: true } },
        landlord: { select: { id: true, fullName: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 5,
    }),
    prisma.transaction.findMany({
      where: {
        agentId: user.id,
        OR: [
          { agentCommissionStatus: { in: ['held', 'pending'] } },
          {
            agentCommissionStatus: 'released',
            agentCommissionReleasedAt: { gte: prevMonthStart, lt: monthEnd },
          },
        ],
      },
      select: {
        agentCommission: true,
        agentCommissionStatus: true,
        agentCommissionReleasedAt: true,
      },
    }),
    prisma.verification.findMany({
      where: { l4AgentId: user.id, l4Status: 'pending', l4ScheduledAt: { gte: now } },
      select: {
        id: true,
        l4ScheduledAt: true,
        listing: { select: { title: true } },
      },
      orderBy: { l4ScheduledAt: 'asc' },
      take: 3,
    }),
    prisma.agentViewing.findMany({
      where: { agentId: user.id, status: 'scheduled', startAt: { gte: now } },
      orderBy: { startAt: 'asc' },
      take: 3,
      select: {
        id: true,
        startAt: true,
        title: true,
        appointmentType: true,
        listing: { select: { title: true } },
      },
    }),
    prisma.marketingListing.count({ where: { agentId: user.id, status: 'published' } }),
    prisma.agentLead.count({ where: { agentId: user.id, createdAt: { gte: monthStart } } }),
    prisma.agentViewing.count({
      where: { agentId: user.id, status: 'scheduled', startAt: { gte: now } },
    }),
  ]);

  const totalUnits = properties.reduce((sum, property) => sum + property.unitCount, 0);
  const occupiedUnits = properties.reduce((sum, property) => sum + property.occupiedUnitCount, 0);
  const vacantUnits = properties.reduce((sum, property) => sum + property.vacantUnitCount, 0);
  const occupancyRate = totalUnits > 0 ? Math.round((occupiedUnits / totalUnits) * 100) : 0;

  // ---- Commission / escrow figures -------------------------------------
  const pendingTransactions = transactions.filter(
    (t) => t.agentCommissionStatus === 'pending' || t.agentCommissionStatus === 'held'
  );
  const pendingCommissionAmount = pendingTransactions.reduce(
    (sum, t) => sum + parseKoboToNaira(Number(t.agentCommission)),
    0
  );
  const pendingCommissionCount = pendingTransactions.length;

  const releasedThisMonth = transactions.filter((t) => {
    if (t.agentCommissionStatus !== 'released' || !t.agentCommissionReleasedAt) return false;
    const at = t.agentCommissionReleasedAt.getTime();
    return at >= monthStart.getTime() && at < monthEnd.getTime();
  });
  const monthEarnings = releasedThisMonth.reduce(
    (sum, t) => sum + parseKoboToNaira(Number(t.agentCommission)),
    0
  );

  const releasedPrevMonth = transactions.filter((t) => {
    if (t.agentCommissionStatus !== 'released' || !t.agentCommissionReleasedAt) return false;
    const at = t.agentCommissionReleasedAt.getTime();
    return at >= prevMonthStart.getTime() && at < monthStart.getTime();
  });
  const previousMonthEarnings = releasedPrevMonth.reduce(
    (sum, t) => sum + parseKoboToNaira(Number(t.agentCommission)),
    0
  );

  // Each active agreement contributes to exactly one segment, including commercial leases.
  const pipelineSegments: AgentPipelineSegment[] = [];
  for (const { rentAmount, listing } of activeAgreements) {
    const commercial =
      listing?.listingType === 'commercial' ||
      ['office', 'shop', 'warehouse'].includes(listing?.propertyType ?? '');
    const label = commercial
      ? 'Commercial'
      : listing?.listingType === 'sale'
        ? 'Sale'
        : ['rent', 'share', 'short_let'].includes(listing?.listingType ?? '')
          ? 'Lease'
          : 'Other';
    let segment = pipelineSegments.find((entry) => entry.label === label);
    if (!segment) {
      segment = { label, value: 0, count: 0 };
      pipelineSegments.push(segment);
    }
    segment.count++;
    segment.value += Number(rentAmount) || Number(listing?.price) || 0;
  }

  // ---- Recent deals table ------------------------------------------------
  const recentDeals: AgentDealRow[] = agreements.slice(0, 5).map((a) => ({
    id: a.id,
    propertyTitle: a.listing?.title ?? 'Unknown Property',
    coverImage: a.listing?.images?.[0]?.url ?? null,
    clientName: a.tenant?.fullName ?? a.landlord?.fullName ?? '—',
    clientType: a.tenant?.fullName ? 'Tenant' : 'Landlord',
    status: a.status,
    dealValue: Number(a.rentAmount) || Number(a.listing?.price) || 0,
    rentPeriod: a.rentPeriod ?? a.listing?.pricePeriod ?? null,
    activityAt: (a.updatedAt ?? a.createdAt).toISOString(),
  }));

  const schedule: AgentScheduleItem[] = [
    ...verifications.flatMap((v) =>
      v.l4ScheduledAt
        ? [
            {
              id: 'inspection-' + v.id,
              kind: 'Site inspection',
              listingTitle: v.listing?.title ?? 'Unassigned listing',
              scheduledAt: v.l4ScheduledAt.toISOString(),
            },
          ]
        : []
    ),
    ...viewings.map((v) => ({
      id: 'viewing-' + v.id,
      kind: v.title || v.appointmentType.replaceAll('_', ' '),
      listingTitle: v.listing.title,
      scheduledAt: v.startAt.toISOString(),
    })),
  ]
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))
    .slice(0, 3);

  const agentAreas = Array.isArray(user.agentAreas)
    ? user.agentAreas.filter((area): area is string => typeof area === 'string')
    : [];

  return (
    <DashboardShell
      navigation={AGENT_NAVIGATION}
      userRole="agent"
      userName={displayName}
      userAvatar={user.avatarUrl || undefined}
    >
      <ErrorBoundary>
        <AgentDashboardClient
          userName={displayName}
          agentTier={user.agentTier}
          agentApproved={user.agentApproved}
          agentAreas={agentAreas}
          managedProperties={properties.length}
          properties={properties
            .slice(0, 3)
            .map(({ id, name, category, area, state, coverImage, unitCount, vacantUnitCount }) => ({
              id,
              name,
              category,
              area,
              state,
              coverImage,
              unitCount,
              vacantUnitCount,
            }))}
          totalUnits={totalUnits}
          occupiedUnits={occupiedUnits}
          vacantUnits={vacantUnits}
          occupancyRate={occupancyRate}
          activeDeals={activeAgreements.length}
          pendingCommissionAmount={pendingCommissionAmount}
          pendingCommissionCount={pendingCommissionCount}
          monthEarnings={monthEarnings}
          previousMonthEarnings={previousMonthEarnings}
          pipelineSegments={pipelineSegments}
          recentDeals={recentDeals}
          totalDeals={totalAgreements}
          schedule={schedule}
          enquiryCount={enquiries}
          clientCount={clientCount}
          pendingInvites={pendingInvites}
          activeMarketingListings={activeMarketingListings}
          newLeads={newLeads}
          upcomingViewings={upcomingViewings}
          today={now.toISOString()}
        />
      </ErrorBoundary>
    </DashboardShell>
  );
}
