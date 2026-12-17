import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { hasFeatureAccess } from '@/lib/entitlements';

export default async function EstatePortfolioAnalyticsLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'estate_manager' && user.role !== 'admin') redirect(getRoleRedirectPath(user.role));
  if (!(await hasFeatureAccess(user.id, 'estate.advanced_reports'))) {
    redirect('/dashboard/estate-manager/subscription?reason=plan');
  }
  return children;
}
