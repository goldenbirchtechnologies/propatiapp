import { redirect } from 'next/navigation';
import DashboardShell from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import MessagePage from '@/components/ui/message-page';
import { ESTATE_MANAGER_NAVIGATION } from '@/lib/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';

export const metadata = {
  title: 'Unified inbox',
  description: 'Property and portfolio conversations for estate managers.',
};

export default async function EstateManagerMessagesPage() {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'estate_manager') redirect('/dashboard');

  return (
    <DashboardShell
      navigation={ESTATE_MANAGER_NAVIGATION}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >
      <ErrorBoundary>
        <MessagePage userId={user.id} userName={user.fullName} userRole={user.role} />
      </ErrorBoundary>
    </DashboardShell>
  );
}
