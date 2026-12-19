import './estate.css';
import { cookies } from 'next/headers';
import { estatePreference, estateSelection, workspacePath } from '@/lib/workspace-selection';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { ActiveOrganizationProvider } from '@/contexts/ActiveOrganizationContext';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ESTATE_MANAGER_NAVIGATION } from '@/lib/navigation';
import type { Organization } from '@/lib/api';
import { getOrganisationPlanLimits } from '@/lib/org-property-access';
import { profileWorkspaces } from '@/lib/workspace-context';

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

  const organisations = profileWorkspaces(user);
  const { organization: selected, stale } = estateSelection(user.id, organisations, (await cookies()).get(estatePreference)?.value);
  if (stale) redirect(workspacePath + '?unavailable=1');
  const planLimits = await Promise.all(
    organisations.map(async (organization) => [
      organization.id,
      await getOrganisationPlanLimits(organization.ownerId),
    ] as const),
  );
  const limitsByOrganisation = new Map(planLimits);
  const initialOrganizations: Organization[] = organisations.map((organization) => ({
    id: organization.id,
    name: organization.name,
    slug: organization.id,
    planTier: limitsByOrganisation.get(organization.id)?.planId === 'ESTATE_STARTER'
      ? 'starter'
      : limitsByOrganisation.get(organization.id)?.planId === 'ESTATE_GROWTH'
        ? 'growth'
        : limitsByOrganisation.get(organization.id)?.planId === 'ESTATE_BUSINESS'
          ? 'enterprise'
          : 'free',
    ownerId: organization.ownerId,
    createdAt: organization.createdAt.toISOString(),
    updatedAt: organization.updatedAt.toISOString(),
  }));
  const initialOrganization = initialOrganizations.find(item => item.id === selected?.id) ?? null;

  return (
    <ActiveOrganizationProvider
      key={user.id + ':' + (selected?.id ?? 'none')}
      accountId={user.id}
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
