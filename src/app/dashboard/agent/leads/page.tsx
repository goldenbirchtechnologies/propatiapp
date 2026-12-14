import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { AGENT_NAVIGATION } from '@/lib/navigation';
import AgentLeadsClient from './AgentLeadsClient';

export default async function AgentLeadsPage() {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));
  const [leads, assignments] = await Promise.all([
    prisma.agentLead.findMany({
      where: { agentId: user.id },
      include: { listing: { select: { title: true, address: true } } },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    }),
    prisma.agentAssignment.findMany({
      where: { agentId: user.id, status: 'active' },
      include: { listing: { select: { id: true, title: true, address: true } } },
      orderBy: { createdAt: 'desc' },
    }),
  ]);
  const properties = assignments
    .filter(
      (assignment) =>
        Array.isArray(assignment.permissions) && assignment.permissions.includes('manage_leads')
    )
    .map((assignment) => assignment.listing);
  return (
    <DashboardShell
      navigation={AGENT_NAVIGATION}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >
      <AgentLeadsClient
        initialLeads={leads.map((lead) => ({ ...lead, createdAt: lead.createdAt.toISOString() }))}
        properties={properties}
      />
    </DashboardShell>
  );
}
