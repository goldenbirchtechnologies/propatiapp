import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { TENANT_NAVIGATION } from '@/lib/navigation';
import TenantRailShell from '@/components/layout/TenantRailShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { loadTenantOverview } from './overview';
import TenantDashboard from './TenantDashboard';

export default async function TenantDashboardPage() {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'tenant') redirect(getRoleRedirectPath(user.role));

  const displayName = user.fullName || 'Tenant';
  const overview = await loadTenantOverview(user.id, displayName);

  return (
    <TenantRailShell
      navigation={TENANT_NAVIGATION}
      userRole="tenant"
      userName={displayName}
      userAvatar={user.avatarUrl || undefined}
    >
      <ErrorBoundary>
        <TenantDashboard data={overview} />
      </ErrorBoundary>
    </TenantRailShell>
  );
}
