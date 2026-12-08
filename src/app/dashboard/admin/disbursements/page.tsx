import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { ADMIN_NAVIGATION } from '@/lib/navigation';
import { DashboardShell } from '@/components/layout/DashboardShell';
import AdminDisbursementsClient from './AdminDisbursementsClient';

export default async function AdminDisbursementsPage() {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'admin') redirect(getRoleRedirectPath(user.role));
  return <DashboardShell navigation={ADMIN_NAVIGATION} userRole="admin" userName={user.fullName || 'Admin'} userAvatar={user.avatarUrl || undefined}><AdminDisbursementsClient /></DashboardShell>;
}
