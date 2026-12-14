import { redirect } from 'next/navigation';
import { getAgentPropertyPermissionListingIds, hasAgentPermission } from '@/lib/agent-access';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { AGENT_NAVIGATION } from '@/lib/navigation';
import AgentScheduleClient from './AgentScheduleClient';
import { prisma } from '@/lib/prisma';

export default async function AgentSchedulePage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string; leadId?: string }>;
}) {
  const { new: action, leadId } = await searchParams;
  const newInspection = action === 'inspection';
  const user = await getCurrentUserWithProfile();

  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));

  const now = new Date();
  const [propertyListings, assignments, leads] = await Promise.all([
    getAgentPropertyPermissionListingIds(user.id, 'schedule_viewings'),
    prisma.agentAssignment.findMany({
      where: {
        agentId: user.id,
        status: 'active',
        OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: now } }],
        AND: [{ OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: now } }] }],
      },
      select: { listingId: true, permissions: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.agentLead.findMany({
      where: { agentId: user.id },
      select: { id: true, name: true, listingId: true },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    }),
  ]);

  // As in hasAgentAccessToListing, a listing-level mandate takes precedence.
  const eligible = new Set(propertyListings);
  for (const { listingId, permissions } of assignments) {
    if (hasAgentPermission(permissions, 'schedule_viewings')) eligible.add(listingId);
    else eligible.delete(listingId);
  }
  const properties = eligible.size
    ? await prisma.listing.findMany({
        where: { id: { in: Array.from(eligible) } },
        select: { id: true, title: true, address: true },
        orderBy: { title: 'asc' },
      })
    : [];

  return (
    <DashboardShell
      navigation={AGENT_NAVIGATION}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >
      <ErrorBoundary>
        {newInspection && !properties.length && (
          <p role="status" className="mb-4 rounded-md border border-border bg-card p-4 text-sm">
            No listings are available for scheduling. Check that your property has a listing and that your
            mandate includes inspections.
          </p>
        )}
        <AgentScheduleClient
          initialLeadId={leadId}
          newInspection={newInspection}
          properties={properties}
          leads={leads}
        />
      </ErrorBoundary>
    </DashboardShell>
  );
}
