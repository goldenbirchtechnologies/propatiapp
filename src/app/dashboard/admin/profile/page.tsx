import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { LanguageSetting } from '@/components/features/localization/locale-switcher';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { ADMIN_NAVIGATION } from '@/lib/navigation';
import AdminProfileClient from './AdminProfileClient';

export default async function AdminProfilePage() {
  const user = await getCurrentUserWithProfile();

  if (!user || user.role !== 'admin') {
    redirect('/dashboard');
  }

  return (
    <DashboardShell
      navigation={ADMIN_NAVIGATION}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >

      <ErrorBoundary>
        <LanguageSetting />

      <AdminProfileClient
        user={{
          fullName: user.fullName ?? '',
          email: user.email ?? '',
          phone: user.phone ?? null,
          role: user.role,
        }}
      />
    
      </ErrorBoundary>
</DashboardShell>
  );
}