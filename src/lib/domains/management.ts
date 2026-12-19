import type { OrgMember, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';

export const membershipSelect = {
  status: true, invitationRevokedAt: true, invitationStatus: true,
  role: true, scope: true, includeFutureProperties: true, propertyIds: true, permissions: true,
} as const;

export type MemberGrant = Pick<OrgMember, keyof typeof membershipSelect>;
export type MembershipState = Pick<MemberGrant, 'status' | 'invitationRevokedAt' | 'invitationStatus'>;
export type ListingScope = { all: boolean; listingIds: string[] };
export type OrganisationScope = ListingScope & { orgId: string };

// Some directly provisioned seats have the legacy invitation default "pending".
// The membership itself must be active. Invitation expiry dates apply before acceptance.
export const activeSeatWhere = {
  status: 'active', invitationRevokedAt: null, invitationStatus: { notIn: ['revoked', 'expired'] },
} satisfies Prisma.OrgMemberWhereInput;

export function isActiveMembership(member: MembershipState) {
  return member.status === 'active' && !member.invitationRevokedAt &&
    !activeSeatWhere.invitationStatus.notIn.includes(member.invitationStatus);
}

export function hasPermission(member: MemberGrant, permission: string) {
  return Array.isArray(member.permissions) && member.permissions.includes(permission);
}

/** Invitations snapshot listing IDs in propertyIds. An empty snapshot grants nothing. */
export function memberListingScope(member: MemberGrant): ListingScope | null {
  if (!isActiveMembership(member)) return null;
  if (member.scope === 'future' || (member.scope === 'current' && member.includeFutureProperties)) return { all: true, listingIds: [] };
  const ids = Array.isArray(member.propertyIds)
    ? member.propertyIds.filter((id): id is string => typeof id === 'string' && !!id.trim()) : [];
  return { all: false, listingIds: [...new Set(ids)] };
}

export function portfolioScope(member: MemberGrant) {
  const permissions = member.role === 'manager'
    ? ['manage_property_operations', 'view_property_performance', 'view_operational_reports']
    : member.role === 'owner_view' ? ['view_property_details', 'view_owned_properties'] : [];
  return permissions.some(key => hasPermission(member, key)) ? memberListingScope(member) : null;
}

export function includesListing(scope: ListingScope | null, listingId?: string | null) {
  return !!scope && (scope.all || (!!listingId && scope.listingIds.includes(listingId)));
}

export function managerListingScope(member: MemberGrant) {
  return member.role === 'manager' ? memberListingScope(member) : null;
}

export async function loadWorkspaceGrants(userId: string, roles: MemberGrant['role'][]) {
  const [owned, memberships] = await Promise.all([
    prisma.organisation.findMany({ where: { ownerId: userId }, select: { id: true } }),
    prisma.orgMember.findMany({
      where: { userId, role: { in: roles }, ...activeSeatWhere },
      select: { orgId: true, ...membershipSelect },
    }),
  ]);
  return { owned, memberships };
}

/** Keep each grant paired with its organisation, including in a multi-estate workspace. */
export async function managerScopes(userId: string, permission?: string): Promise<OrganisationScope[]> {
  const { owned, memberships } = await loadWorkspaceGrants(userId, ['manager']);
  const scopes = new Map<string, OrganisationScope>();
  for (const { id } of owned) scopes.set(id, { orgId: id, all: true, listingIds: [] });
  for (const member of memberships) {
    if (scopes.has(member.orgId) || (permission && !hasPermission(member, permission))) continue;
    const scope = managerListingScope(member);
    if (scope && (scope.all || scope.listingIds.length)) scopes.set(member.orgId, { orgId: member.orgId, ...scope });
  }
  return [...scopes.values()];
}
