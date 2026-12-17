import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { hasFeatureAccess } from '@/lib/entitlements';

export default async function AgentAnalyticsLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));
  if (!(await hasFeatureAccess(user.id, 'agent.listing_analytics'))) {
    redirect('/dashboard/agent/subscription?reason=plan');
  }
  return children;
}
