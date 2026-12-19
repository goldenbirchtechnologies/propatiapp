import type { UserRole } from '@prisma/client';
import { portfolioScope } from '@/lib/domains/management';
import { canManageTeam, resolveWorkspaceContext } from '@/lib/workspace-context';
import { effectivePlan } from '@/lib/billing';
import { plans } from '@/lib/plans';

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
 * Organisation limits are derived from the owner's effective subscription.
 * The numeric columns on organisations are retained as a cache for older
 * consumers, but must not be used as the authorization source: they can lag
 * briefly behind payment confirmation or expiry processing.
 */
export async function getOrganisationPlanLimits(ownerId: string) {
  const planId = await effectivePlan(ownerId);
  const plan = planId ? plans[planId] : undefined;
  if (!plan || plan.role !== 'estate_manager') return null;
  return {
    planId,
    maxBuildings: plan.limits.buildings ?? 0,
    maxListings: plan.limits.listings ?? 0,
    maxUnits: plan.limits.units ?? 0,
    maxSeats: plan.limits.seats ?? 0,
    maxResidents: plan.limits.residents ?? 0,
  };
}

/**
 * Shared organisation scope and write authority for the estate property
 * registry. These legacy handlers operate on the whole registry. A listing
 * snapshot only authorizes the scoped listing and workspace queries.
 */
export async function getOrgPropertyAccess(
  user: CurrentUser,
  orgId: string,
  permission: 'view' | 'manage' = 'view',
): Promise<OrgPropertyAccess> {
  const context = await resolveWorkspaceContext(user, orgId, { allowPlatformAdmin: true });
  if (!context.allowed) return context;
  const { org } = context;

  if (user.role === 'admin') {
    return { allowed: true, isOwner: false, canManage: true, org };
  }

  const isOwner = context.access === 'owner';
  if (context.member && !portfolioScope(context.member)?.all) {
    return { allowed: false, status: 403, error: 'FORBIDDEN: Organisation-wide property access required' };
  }
  const canManage = canManageTeam(context);
  if (permission === 'manage' && !canManage) {
    return {
      allowed: false,
      status: 403,
      error: 'FORBIDDEN: Only the organisation owner or manager can change property records',
    };
  }

  const limits = await getOrganisationPlanLimits(org.ownerId);
  const currentOrg = limits ? { ...org, maxUnits: limits.maxUnits } : org;
  return { allowed: true, isOwner, canManage, org: currentOrg };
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
