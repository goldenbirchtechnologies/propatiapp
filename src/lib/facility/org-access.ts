import type { OrgMember, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';

export type MaintenanceOrgAction = 'view' | 'create' | 'assign' | 'update' | 'resolve';

const permissionByAction: Record<MaintenanceOrgAction, string> = {
  view: 'view_maintenance', create: 'create_maintenance', assign: 'assign_maintenance',
  update: 'update_maintenance', resolve: 'resolve_maintenance',
};

function stringArray(value: Prisma.JsonValue): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function allowsMember(member: OrgMember, listingId: string | null, action: MaintenanceOrgAction) {
  if (member.status !== 'active' || !['manager', 'maintenance'].includes(member.role)) return false;
  if (!stringArray(member.permissions).includes(permissionByAction[action])) return false;
  if (member.scope === 'future' || member.includeFutureProperties) return true;
  return !!listingId && stringArray(member.propertyIds).includes(listingId);
}

export async function canAccessOrgMaintenance(
  userId: string, orgId: string, listingId: string | null, action: MaintenanceOrgAction,
) {
  const org = await prisma.organisation.findUnique({ where: { id: orgId }, select: { ownerId: true } });
  if (!org) return false;
  if (org.ownerId === userId) return true;
  const member = await prisma.orgMember.findUnique({ where: { orgId_userId: { orgId, userId } } });
  return !!member && allowsMember(member, listingId, action);
}

/** The same permission and listing scope used by single-ticket checks, for collection queries. */
export async function orgMaintenanceListingScope(userId: string, orgId: string, action: MaintenanceOrgAction) {
  const org = await prisma.organisation.findUnique({ where: { id: orgId }, select: { ownerId: true } });
  if (!org) return null;
  if (org.ownerId === userId) return { all: true, listingIds: [] as string[] };
  const member = await prisma.orgMember.findUnique({ where: { orgId_userId: { orgId, userId } } });
  if (!member || member.status !== 'active' || !['manager', 'maintenance'].includes(member.role)) return null;
  if (!stringArray(member.permissions).includes(permissionByAction[action])) return null;
  if (member.scope === 'future' || member.includeFutureProperties) return { all: true, listingIds: [] as string[] };
  return { all: false, listingIds: stringArray(member.propertyIds) };
}

/** Organisations where a user has the requested maintenance permission. */
export async function maintenanceOrgScopes(userId: string, action: MaintenanceOrgAction) {
  const [owned, memberships] = await Promise.all([
    prisma.organisation.findMany({ where: { ownerId: userId }, select: { id: true } }),
    prisma.orgMember.findMany({ where: { userId, status: 'active', role: { in: ['manager', 'maintenance'] } }, select: { orgId: true } }),
  ]);
  const orgIds = [...new Set([...owned.map(({ id }) => id), ...memberships.map(({ orgId }) => orgId)])];
  const scopes = await Promise.all(orgIds.map(async (orgId) => ({
    orgId,
    scope: await orgMaintenanceListingScope(userId, orgId, action),
  })));
  return scopes.filter((item): item is { orgId: string; scope: NonNullable<typeof item.scope> } => item.scope !== null);
}

export async function estateManagerMaintenanceWhere(userId: string): Promise<Prisma.MaintenanceTicketWhereInput> {
  const [owned, memberships] = await Promise.all([
    prisma.organisation.findMany({ where: { ownerId: userId }, select: { id: true } }),
    prisma.orgMember.findMany({ where: { userId, status: 'active', role: { in: ['manager', 'maintenance'] } } }),
  ]);
  const OR: Prisma.MaintenanceTicketWhereInput[] = [
    { orgId: { in: owned.map((org) => org.id) } },
    { space: { property: { ownerId: userId } } },
  ];
  for (const member of memberships) {
    if (!stringArray(member.permissions).includes(permissionByAction.view)) continue;
    if (member.scope === 'future' || member.includeFutureProperties) {
      OR.push({ orgId: member.orgId });
    } else {
      const listingIds = stringArray(member.propertyIds);
      if (listingIds.length) OR.push({ orgId: member.orgId, listingId: { in: listingIds } });
    }
  }
  return { OR };
}
