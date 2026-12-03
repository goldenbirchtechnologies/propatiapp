import { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { AGENT_NAVIGATION } from '@/lib/navigation';
import { loadAgentPortfolio } from '@/lib/agent-workspace';
import AgentPropertiesClient from './AgentPropertiesClient';

export const metadata: Metadata = {
  title: 'Managed Properties | PROPATI',
  description: 'Manage assigned properties, units, mandates and marketplace activity.',
};

export const dynamic = 'force-dynamic';

export default async function AgentPropertiesPage() {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));

  const estates = await loadAgentPortfolio(user.id);

  return (
    <DashboardShell
      navigation={AGENT_NAVIGATION}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
      hideGlobalSearch
    >
      <ErrorBoundary>
        <AgentPropertiesClient estates={estates} />
      </ErrorBoundary>
    </DashboardShell>
  );
}
