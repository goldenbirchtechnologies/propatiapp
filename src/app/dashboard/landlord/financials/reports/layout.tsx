import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { hasFeatureAccess } from '@/lib/entitlements';

export default async function LandlordFinancialReportsLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'landlord') redirect(getRoleRedirectPath(user.role));
  if (!(await hasFeatureAccess(user.id, 'landlord.financial_reports'))) {
    redirect('/dashboard/landlord/subscription?reason=plan');
  }
  return children;
}
