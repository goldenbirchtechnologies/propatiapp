import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { hasAgentPermission } from '@/lib/agent-access';
import { prisma } from '@/lib/prisma';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { AGENT_NAVIGATION } from '@/lib/navigation';
import AgentTurnoverClient from './AgentTurnoverClient';

export default async function AgentTurnoverPage() {
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'agent') redirect('/dashboard');
  const now = new Date();
  const assignments = await prisma.agentAssignment.findMany({
    where: {
      agentId: user.id,
      status: 'active',
      OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: now } }],
      AND: [{ OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: now } }] }],
    },
    include: { listing: { select: { id: true, title: true, address: true } } },
    orderBy: { updatedAt: 'desc' },
  });
  const properties = assignments
    .filter((assignment) =>
      hasAgentPermission(assignment.permissions, 'manage_turnover_tasks', 'manage_turnover')
    )
    .map((assignment) => assignment.listing)
    .filter(
      (listing, index, current) => current.findIndex((item) => item.id === listing.id) === index
    );
  return (
    <DashboardShell
      navigation={AGENT_NAVIGATION}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >
      <ErrorBoundary>
        <AgentTurnoverClient properties={properties} />
      </ErrorBoundary>
    </DashboardShell>
  );
}
