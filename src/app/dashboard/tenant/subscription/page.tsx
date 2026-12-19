import { redirect } from 'next/navigation';
import { getCurrentUser, getRoleRedirectPath } from '@/lib/auth';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { getNavigationForRole } from '@/lib/navigation';
import TenantSubscriptionCenter from './TenantSubscriptionCenter';

export default async function Page() {
  const user = await getCurrentUser();
  if (!user) redirect('/sign-in');
  if (user.role !== 'tenant') redirect(getRoleRedirectPath(user.role));
  return (
    <DashboardShell
      navigation={getNavigationForRole(user.role)}
      userRole={user.role}
      userName={user.fullName}
    >
      <TenantSubscriptionCenter identityVerified={user.idVerified || user.ninVerified} />
    </DashboardShell>
  );
}
