import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { getOnboardingSnapshot } from '@/lib/onboarding/status';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { LANDLORD_NAVIGATION } from '@/lib/navigation';
import AddPropertyClient from './AddPropertyClient';

export const metadata = {
  title: 'Add Property – Landlord',
  description: 'Register a property asset and its space inventory',
};

export default async function AddPropertyPage() {
  // Auth check outside try/catch — redirect() throws NEXT_REDIRECT which must
  // not be swallowed by a catch block (see AGENTS.md critical rules).
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'landlord') {
    redirect('/dashboard');
  }

  // Draft registration is open to every landlord. Marketplace publication is
  // intentionally a separate workflow from asset registration.
  const snapshot = await getOnboardingSnapshot(user.id);
  const onboardingBlocked = Boolean(snapshot?.required && snapshot.status !== 'completed');

  const shell = (children: React.ReactNode) => (
    <DashboardShell
      navigation={LANDLORD_NAVIGATION}
      userRole="landlord"
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >
      {children}
    </DashboardShell>
  );

  return shell(
    <ErrorBoundary>
      <AddPropertyClient blocked={onboardingBlocked} />
    </ErrorBoundary>
  );
}
