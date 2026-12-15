import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import TenantRailShell from '@/components/layout/TenantRailShell';
import { TENANT_NAVIGATION } from '@/lib/navigation';
import { SigningRoom } from '@/components/agreements/SigningRoom';

export default async function TenantAgreementSignPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  const { id } = await params;
  if (user.role !== 'tenant')
    redirect(getRoleRedirectPath(user.role) + '/agreements/' + id + '/sign');
  return (
    <TenantRailShell
      navigation={TENANT_NAVIGATION}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
      hideOnboardingOverlay
    >
      <SigningRoom id={id} back="/dashboard/tenant/agreements" />
    </TenantRailShell>
  );
}
