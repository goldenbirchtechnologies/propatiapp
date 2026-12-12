import { redirect } from 'next/navigation';
import DashboardShell from '@/components/layout/DashboardShell';
import { getRoleRedirectPath, getCurrentUserWithProfile } from '@/lib/auth';
import {
  ADMIN_NAVIGATION,
  AGENT_NAVIGATION,
  ESTATE_MANAGER_NAVIGATION,
  LANDLORD_NAVIGATION,
  TENANT_NAVIGATION,
  type NavItem,
  type NavSection,
} from '@/lib/navigation';
import ElectricityWorkspace from './ElectricityWorkspace';

export type ElectricityDashboardRole = 'tenant' | 'landlord' | 'agent' | 'estate_manager' | 'admin';

const navigation: Record<ElectricityDashboardRole, Array<NavItem | NavSection>> = {
  tenant: TENANT_NAVIGATION,
  landlord: LANDLORD_NAVIGATION,
  agent: AGENT_NAVIGATION,
  estate_manager: ESTATE_MANAGER_NAVIGATION,
  admin: ADMIN_NAVIGATION,
};

export default async function ElectricityDashboardPage({ role }: { role: ElectricityDashboardRole }) {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== role) redirect(getRoleRedirectPath(user.role));

  return (
    <DashboardShell
      navigation={navigation[role]}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >
      <ElectricityWorkspace role={role} />
    </DashboardShell>
  );
}
