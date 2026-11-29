import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { AGENT_NAVIGATION } from '@/lib/navigation';
import AgentVerificationsClient from './AgentVerificationsClient';
import { prisma } from '@/lib/prisma';

export default async function Page() {
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'agent') redirect('/dashboard');

  const licenses = await prisma.agentLicense.findMany({
    where: { agentId: user.id },
    orderBy: { submittedAt: 'desc' },
    select: { id: true, licenseType: true, status: true, submittedAt: true, referenceId: true },
  });

  return (
    <DashboardShell
      navigation={AGENT_NAVIGATION}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >

      <ErrorBoundary>

      <AgentVerificationsClient licenses={licenses.map((license) => ({ ...license, submittedAt: license.submittedAt.toISOString() }))} />
    
      </ErrorBoundary>
</DashboardShell>
  );
}
