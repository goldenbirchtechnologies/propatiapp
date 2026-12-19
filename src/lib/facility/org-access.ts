import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { includesListing, loadWorkspaceGrants } from '@/lib/domains/management';
import { maintenanceScope, type MaintenanceOrgAction } from '@/lib/domains/services';

export type { MaintenanceOrgAction } from '@/lib/domains/services';

export async function canAccessOrgMaintenance(
  userId: string, orgId: string, listingId: string | null, action: MaintenanceOrgAction,
) {
  return includesListing(await orgMaintenanceListingScope(userId, orgId, action), listingId);
}

/** The same permission and listing scope used by single-ticket checks, for collection queries. */
export async function orgMaintenanceListingScope(userId: string, orgId: string, action: MaintenanceOrgAction) {
  const org = await prisma.organisation.findUnique({ where: { id: orgId }, select: { ownerId: true } });
  if (!org) return null;
  if (org.ownerId === userId) return { all: true, listingIds: [] as string[] };
  const member = await prisma.orgMember.findUnique({ where: { orgId_userId: { orgId, userId } } });
  return member ? maintenanceScope(member, action) : null;
}

/** Organisations where a user has the requested maintenance permission. */
export async function maintenanceOrgScopes(userId: string, action: MaintenanceOrgAction) {
  const { owned, memberships } = await loadWorkspaceGrants(userId, ['manager', 'maintenance']);
  const ownedIds = new Set(owned.map(({ id }) => id));
  return [
    ...owned.map(({ id }) => ({ orgId: id, scope: { all: true, listingIds: [] as string[] } })),
    ...memberships.flatMap(member => {
      const scope = maintenanceScope(member, action);
      return scope && !ownedIds.has(member.orgId) ? [{ orgId: member.orgId, scope }] : [];
    }),
  ];
}

export async function estateManagerMaintenanceWhere(userId: string): Promise<Prisma.MaintenanceTicketWhereInput> {
  const { owned, memberships } = await loadWorkspaceGrants(userId, ['manager', 'maintenance']);
  const OR: Prisma.MaintenanceTicketWhereInput[] = [
    { orgId: { in: owned.map((org) => org.id) } },
    { space: { property: { ownerId: userId } } },
  ];
  for (const member of memberships) {
    const scope = maintenanceScope(member, 'view');
    if (!scope) continue;
    if (scope.all) OR.push({ orgId: member.orgId });
    else if (scope.listingIds.length) OR.push({ orgId: member.orgId, listingId: { in: scope.listingIds } });
  }
  return { OR };
}
