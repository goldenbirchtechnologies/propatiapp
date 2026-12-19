import type { Organisation, OrgMember, User } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { activeSeatWhere, hasPermission, memberListingScope, isActiveMembership, membershipSelect, type MemberGrant, type MembershipState } from './domains/management';

export type Actor = Pick<User, 'id' | 'role'>;
type Workspace = Pick<Organisation, 'id' | 'name' | 'ownerId' | 'maxUnits'>;

export type WorkspaceContext =
  | { allowed: false; status: 403 | 404; error: string }
  | { allowed: true; org: Workspace; access: 'owner'; member: null }
  | { allowed: true; org: Workspace; access: 'platform_admin'; member: null }
  | { allowed: true; org: Workspace; access: 'member'; member: MemberGrant };

/** Resolve the requested organisation afresh. A portal, cookie or saved selection
 * is never evidence of access. Resource permissions belong to the caller. */
export async function resolveWorkspaceContext(
  actor: Actor,
  orgId: string,
  options: { allowPlatformAdmin?: boolean } = {},
): Promise<WorkspaceContext> {
  const org = await prisma.organisation.findUnique({
    where: { id: orgId },
    select: { id: true, name: true, ownerId: true, maxUnits: true },
  });
  if (!org) return { allowed: false, status: 404, error: 'Organization not found' };
  if (org.ownerId === actor.id) return { allowed: true, org, access: 'owner', member: null };
  if (options.allowPlatformAdmin && actor.role === 'admin') {
    return { allowed: true, org, access: 'platform_admin', member: null };
  }

  const member = await prisma.orgMember.findUnique({
    where: { orgId_userId: { orgId, userId: actor.id } },
    select: membershipSelect,
  });
  if (!member || !isActiveMembership(member)) {
    return { allowed: false, status: 403, error: 'FORBIDDEN' };
  }
  return { allowed: true, org, access: 'member', member };
}

/** Editing the whole team requires organisation-wide authority. A listing assignment is insufficient. */
export function canManageTeam(context: WorkspaceContext) {
  if (!context.allowed || context.access === 'platform_admin') return false;
  if (context.access === 'owner') return true;
  const { member } = context;
  return member.role === 'manager' && memberListingScope(member)?.all === true &&
    hasPermission(member, 'manage_property_operations');
}

export type WorkspaceSeat = 'owner' | OrgMember['role'];
export type WorkspaceChoice = { id: string; name: string; seat: WorkspaceSeat };

/** Never send a member roster, invite token, billing contact or raw permissions to the picker. */
export async function workspaceChoices(userId: string): Promise<WorkspaceChoice[]> {
  const mine = { userId, ...activeSeatWhere };
  const rows = await prisma.organisation.findMany({
    where: { OR: [{ ownerId: userId }, { members: { some: mine } }] },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    select: {
      id: true, name: true, ownerId: true,
      members: { where: mine, select: { role: true }, take: 1 },
    },
  });
  const choices: WorkspaceChoice[] = [];
  for (const { id, name, ownerId, members } of rows) {
    const seat = ownerId === userId ? 'owner' : members[0]?.role;
    if (seat) choices.push({ id, name, seat });
  }
  return choices.sort((a, b) => Number(b.seat === 'owner') - Number(a.seat === 'owner'));
}

/** The dashboard already loads these relations. Keep owner-first order and
 * avoid showing an organisation twice when its owner also has a member row. */
export function profileWorkspaces<T extends Pick<Organisation, 'id' | 'ownerId'>>(user: {
  id: string;
  ownedOrganisations: T[];
  orgMemberships: (MembershipState & Pick<OrgMember, 'orgId' | 'userId'> & { org: T })[];
}): T[] {
  const organisations = new Map<string, T>();
  for (const org of user.ownedOrganisations) {
    if (org.ownerId === user.id) organisations.set(org.id, org);
  }
  for (const member of user.orgMemberships) {
    if (!isActiveMembership(member)) continue;
    if (member.userId !== user.id || member.orgId !== member.org.id || organisations.has(member.orgId)) continue;
    organisations.set(member.orgId, member.org);
  }
  return [...organisations.values()];
}
