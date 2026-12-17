import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { hasFeatureAccess } from '@/lib/entitlements';

export default async function AgentTeamLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));
  if (!(await hasFeatureAccess(user.id, 'agent.delegated_team'))) {
    redirect('/dashboard/agent/subscription?reason=plan');
  }
  return children;
}
