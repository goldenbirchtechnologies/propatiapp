import s from '@/components/support/support.module.css';
import { redirect } from 'next/navigation';
import DashboardShell from '@/components/layout/DashboardShell';
import { getNavigationForRole } from '@/lib/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';

export default async function SupportLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');

  return (
    <DashboardShell
      navigation={getNavigationForRole(user.role)}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >
      <div className={s.support}>{children}</div>
    </DashboardShell>
  );
}
