import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { AGENT_NAVIGATION } from '@/lib/navigation';
import {
  getAgentWithdrawalOverview,
  listAgentWithdrawals,
} from '@/lib/agent-withdrawals';
import AgentWithdrawalsClient from './AgentWithdrawalsClient';

export const dynamic = 'force-dynamic';

export default async function AgentWithdrawalsPage() {
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'agent') redirect('/dashboard');

  const [overview, history] = await Promise.all([
    getAgentWithdrawalOverview(user.id),
    listAgentWithdrawals(user.id, { page: 1, limit: 20 }),
  ]);

  return (
    <DashboardShell
      navigation={AGENT_NAVIGATION}
      userRole="agent"
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >
      <ErrorBoundary>
        <AgentWithdrawalsClient
          overview={overview}
          initialHistory={history}
        />
      </ErrorBoundary>
    </DashboardShell>
  );
}
