import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { getNavigationForRole } from '@/lib/navigation';

export default async function AgreementDetailLayout({
  params,
  children,
}: {
  params: Promise<{ role: string; id: string }>;
  children: React.ReactNode;
}) {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  const { role, id } = await params;
  const home = getRoleRedirectPath(user.role);
  if (home !== '/dashboard/' + role) redirect(home + '/agreements/' + id + '/sign');
  return (
    <DashboardShell
      navigation={getNavigationForRole(user.role)}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >
      {children}
    </DashboardShell>
  );
}
