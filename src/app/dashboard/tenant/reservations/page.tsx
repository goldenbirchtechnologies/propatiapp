import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { TENANT_NAVIGATION } from '@/lib/navigation';
import TenantRailShell from '@/components/layout/TenantRailShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import TenantReservationsClient from './TenantReservationsClient';

export const metadata = {
  title: 'My reservations',
  description: 'Manage your shortlet bookings, upcoming stays, payments and reservation details.',
};

export default async function TenantReservationsPage() {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'tenant') redirect(getRoleRedirectPath(user.role));

  return (
    <TenantRailShell navigation={TENANT_NAVIGATION} userRole="tenant" userName={user.fullName} userAvatar={user.avatarUrl || undefined} hideOnboardingOverlay>
      <ErrorBoundary>
        <TenantReservationsClient />
      </ErrorBoundary>
    </TenantRailShell>
  );
}
