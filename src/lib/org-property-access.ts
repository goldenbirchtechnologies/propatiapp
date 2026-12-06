import type { UserRole } from '@prisma/client';
import { prisma } from '@/lib/prisma';

type CurrentUser = {
  id: string;
  role: UserRole;
};

export type OrgPropertyAccess =
  | {
      allowed: true;
      isOwner: boolean;
      canManage: boolean;
      org: { id: string; name: string; ownerId: string; maxUnits: number };
    }
  | { allowed: false; status: 403 | 404; error: string };

/**
 * Shared organisation scope and write authority for the estate property
 * registry. Viewing includes active organisation members; management is
 * limited to the owner, managers and platform admins.
 */
export async function getOrgPropertyAccess(
  user: CurrentUser,
  orgId: string,
  permission: 'view' | 'manage' = 'view',
): Promise<OrgPropertyAccess> {
  const org = await prisma.organisation.findUnique({
    where: { id: orgId },
    select: { id: true, name: true, ownerId: true, maxUnits: true },
  });

  if (!org) {
    return { allowed: false, status: 404, error: 'Organization not found' };
  }

  if (user.role === 'admin') {
    return { allowed: true, isOwner: false, canManage: true, org };
  }

  const membership = await prisma.orgMember.findUnique({
    where: { orgId_userId: { orgId, userId: user.id } },
    select: { role: true, status: true },
  });

  const isOwner = org.ownerId === user.id;
  const activeMember = membership?.status === 'active';
  if (!isOwner && !activeMember) {
    return { allowed: false, status: 403, error: 'FORBIDDEN' };
  }

  const canManage = isOwner || membership?.role === 'manager';
  if (permission === 'manage' && !canManage) {
    return {
      allowed: false,
      status: 403,
      error: 'FORBIDDEN: Only the organisation owner or manager can change property records',
    };
  }

  return { allowed: true, isOwner, canManage, org };
}

export function serialiseBuilding(building: {
  createdAt: Date;
  updatedAt: Date;
  archivedAt?: Date | null;
  managementStartDate?: Date | null;
  [key: string]: unknown;
}) {
  return {
    ...building,
    createdAt: building.createdAt.toISOString(),
    updatedAt: building.updatedAt.toISOString(),
    archivedAt: building.archivedAt?.toISOString() ?? null,
    managementStartDate: building.managementStartDate?.toISOString() ?? null,
  };
}
