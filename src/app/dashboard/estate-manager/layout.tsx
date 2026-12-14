import './estate.css';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { ActiveOrganizationProvider } from '@/contexts/ActiveOrganizationContext';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ESTATE_MANAGER_NAVIGATION } from '@/lib/navigation';
import type { Organization } from '@/lib/api';

export default async function EstateManagerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUserWithProfile();
  if (!user) {
    redirect('/sign-in');
  }
  if (user.role !== 'estate_manager') {
    redirect(getRoleRedirectPath(user.role));
  }

  const initialOrganizations: Organization[] = [
    ...(user.ownedOrganisations || []),
    ...(user.orgMemberships?.map((membership) => membership.org) || []),
  ].map((organization) => ({
    id: organization.id,
    name: organization.name,
    slug: organization.id,
    planTier: organization.planTier,
    ownerId: organization.ownerId,
    createdAt: organization.createdAt.toISOString(),
    updatedAt: organization.updatedAt.toISOString(),
  }));
  const initialOrganization = initialOrganizations[0] || null;

  return (
    <ActiveOrganizationProvider
      initialOrganizations={initialOrganizations}
      initialOrganization={initialOrganization}
    >
      <DashboardShell
        navigation={ESTATE_MANAGER_NAVIGATION}
        userRole={user.role}
        userName={user.fullName}
        userAvatar={user.avatarUrl || undefined}
        orgName={initialOrganization?.name || null}
      >
        {children}
      </DashboardShell>
    </ActiveOrganizationProvider>
  );
}
