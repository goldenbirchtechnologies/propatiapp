import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { AGENT_NAVIGATION } from '@/lib/navigation';
import AgentScheduleClient from './AgentScheduleClient';
import { prisma } from '@/lib/prisma';

export default async function AgentSchedulePage() {
  const user = await getCurrentUserWithProfile();

  if (!user || user.role !== 'agent') {
    redirect('/dashboard');
  }

  const now = new Date();
  const [assignments, leads] = await Promise.all([
    prisma.agentAssignment.findMany({
      where: { agentId: user.id, status: 'active', OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: now } }], AND: [{ OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: now } }] }] },
      include: { listing: { select: { id: true, title: true, address: true } } },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.agentLead.findMany({ where: { agentId: user.id }, select: { id: true, name: true, listingId: true }, orderBy: { updatedAt: 'desc' }, take: 100 }),
  ]);

  const properties = assignments.filter((assignment) => Array.isArray(assignment.permissions) && assignment.permissions.includes('schedule_viewings')).map((assignment) => assignment.listing);

  return (
    <DashboardShell
      navigation={AGENT_NAVIGATION}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >

      <ErrorBoundary>

      <AgentScheduleClient properties={properties} leads={leads} />
    
      </ErrorBoundary>
</DashboardShell>
  );
}
