import { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { AGENT_NAVIGATION } from '@/lib/navigation';
import { loadAgentListingWorkspace } from '@/lib/agent-listing-workspace';
import AgentListingsWorkspace from './AgentListingsWorkspace';

export const metadata: Metadata = {
  title: 'My Listings | PROPATI',
  description: 'Manage assigned properties and marketplace adverts from one agent workspace.',
};

export const dynamic = 'force-dynamic';

export default async function AgentListingsPage() {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));

  const workspace = await loadAgentListingWorkspace({
    id: user.id,
    email: user.email,
  });

  return (
    <DashboardShell
      navigation={AGENT_NAVIGATION}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
      hideGlobalSearch
    >
      <ErrorBoundary>
        <AgentListingsWorkspace
          initialRows={workspace.rows}
          attentionItems={workspace.attentionItems}
          agentName={user.fullName || 'Agent'}
        />
      </ErrorBoundary>
    </DashboardShell>
  );
}
