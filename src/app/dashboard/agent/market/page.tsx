import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { AGENT_NAVIGATION } from '@/lib/navigation';
import { loadAgentMarketOverview } from '@/lib/agent-market-overview';
import AgentMarketClient from './AgentMarketClient';

export const metadata: Metadata = {
  title: 'Market Overview | PropatiBox',
  description: 'Published marketplace performance for listings under your agent mandate.',
};

export const dynamic = 'force-dynamic';

export default async function Page() {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));

  const overview = await loadAgentMarketOverview(user.id);

  return (
    <DashboardShell
      navigation={AGENT_NAVIGATION}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >
      <ErrorBoundary>
        <AgentMarketClient overview={overview} />
      </ErrorBoundary>
    </DashboardShell>
  );
}
