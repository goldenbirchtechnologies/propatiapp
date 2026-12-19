import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { getNavigationForRole } from '@/lib/navigation';
import { ReactNode } from 'react';
import { UserRole } from '@prisma/client';
import { cookies } from 'next/headers';
import { estatePreference, estateSelection } from '@/lib/workspace-selection';
import { profileWorkspaces } from '@/lib/workspace-context';

export const dynamic = 'force-dynamic';

// Map URL slug → canonical Prisma role
const SLUG_TO_ROLE: Record<string, UserRole> = {
  landlord: 'landlord',
  tenant: 'tenant',
  agent: 'agent',
  admin: 'admin',
  'estate-manager': 'estate_manager',
};

export default async function RoleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ role: string }>;
}) {
  const user = await getCurrentUserWithProfile();

  if (!user) {
    redirect('/sign-in');
  }

  const { role: roleSlug } = await params;
  const canonicalRole = SLUG_TO_ROLE[roleSlug.toLowerCase()] ?? (roleSlug as UserRole);

  // Enforce that the URL role matches the authenticated user's actual role from Prisma
  if (user.role !== canonicalRole) {
    redirect(getRoleRedirectPath(user.role));
  }

  const navigation = getNavigationForRole(canonicalRole);
  const displayName = user.fullName || 'User';

  const orgName = user.role === 'estate_manager'
    ? estateSelection(user.id, profileWorkspaces(user), (await cookies()).get(estatePreference)?.value).organization?.name
    : null;

  return (
    <DashboardShell
      navigation={navigation}
      userRole={canonicalRole}
      userName={displayName}
      userAvatar={user.avatarUrl || undefined}
      orgName={orgName}
    >
      {children}
    </DashboardShell>
  );
}
