import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { LANDLORD_NAVIGATION } from '@/lib/navigation';
import NotificationsInboxClient from '@/components/notifications/NotificationsInboxClient';

export const metadata = {
  title: 'Notifications – Landlord',
  description: 'Stay informed about activity across your properties and team.',
};

export default async function LandlordNotificationsPage() {
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'landlord') redirect('/dashboard');

  return (
    <DashboardShell navigation={LANDLORD_NAVIGATION} userRole="landlord" userName={user.fullName} userAvatar={user.avatarUrl || undefined}>
      <ErrorBoundary><NotificationsInboxClient role="landlord" /></ErrorBoundary>
    </DashboardShell>
  );
}
