import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import TenantRailShell from '@/components/layout/TenantRailShell';
import { TENANT_NAVIGATION } from '@/lib/navigation';
import TenantSecurityClient from './TenantSecurityClient';

export default async function TenantAccountSecurityPage() {
  const user = await getCurrentUser();
  if (!user || user.role !== 'tenant') redirect('/dashboard');

  return (
    <TenantRailShell
      navigation={TENANT_NAVIGATION}
      userRole="tenant"
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >
      <TenantSecurityClient initialEmailVerified={user.emailVerified} />
    </TenantRailShell>
  );
}
