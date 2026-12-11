import { prisma } from '@/lib/prisma';
import { hasAgentAccessToListing } from '@/lib/agent-access';

export type ConversationAccessUser = { id: string; role: string };

export type ConversationAccessRecord = {
  listingId?: string | null;
  propertyId?: string | null;
  bookingId?: string | null;
  landlordId?: string | null;
  tenantId?: string | null;
  agentId?: string | null;
  orgId?: string | null;
  participants?: unknown;
};

export function parseConversationParticipants(raw: unknown): Array<{ userId: string; role?: string }> {
  let value = raw;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(value)) return [];
  return value.filter((participant): participant is { userId: string; role?: string } =>
    typeof participant === 'object' && participant !== null &&
    typeof (participant as { userId?: unknown }).userId === 'string'
  );
}

export async function getEstateManagerOrganisationIds(userId: string): Promise<string[]> {
  const [owned, memberships] = await Promise.all([
    prisma.organisation.findMany({ where: { ownerId: userId }, select: { id: true } }),
    prisma.orgMember.findMany({ where: { userId, status: 'active' }, select: { orgId: true } }),
  ]);
  return Array.from(new Set([...owned.map((organisation) => organisation.id), ...memberships.map((membership) => membership.orgId)]));
}

function jsonStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

/**
 * Check a manager's actual listing scope. Organisation owners can access all
 * linked listings; members need an active membership and either an all/future
 * scope or an explicit listing/property assignment.
 */
export async function canEstateManagerAccessListing(
  userId: string,
  orgId: string,
  listingId: string,
  propertyId?: string | null,
): Promise<boolean> {
  const [organisation, membership] = await Promise.all([
    prisma.organisation.findUnique({ where: { id: orgId }, select: { ownerId: true } }),
    prisma.orgMember.findUnique({
      where: { orgId_userId: { orgId, userId } },
      select: { status: true, scope: true, propertyIds: true, includeFutureProperties: true },
    }),
  ]);
  if (!organisation) return false;
  if (organisation.ownerId === userId) return true;
  if (!membership || membership.status !== 'active') return false;
  if (membership.scope === 'future' || membership.includeFutureProperties) return true;
  const assignedIds = jsonStringArray(membership.propertyIds);
  return assignedIds.includes(listingId) || (!!propertyId && assignedIds.includes(propertyId));
}

/** Conversation list scope used to keep estate managers' SQL candidate query narrow. */
export async function getEstateManagerConversationScope(userId: string): Promise<{ orgIds: string[]; listingIds: string[] }> {
  const [owned, memberships] = await Promise.all([
    prisma.organisation.findMany({ where: { ownerId: userId }, select: { id: true } }),
    prisma.orgMember.findMany({
      where: { userId, status: 'active' },
      select: { orgId: true, scope: true, propertyIds: true, includeFutureProperties: true },
    }),
  ]);
  const orgIds = new Set(owned.map((organisation) => organisation.id));
  const listingIds = new Set<string>();
  for (const membership of memberships) {
    if (membership.scope === 'future' || membership.includeFutureProperties) orgIds.add(membership.orgId);
    else jsonStringArray(membership.propertyIds).forEach((id) => listingIds.add(id));
  }
  return { orgIds: Array.from(orgIds), listingIds: Array.from(listingIds) };
}

/**
 * Admin status alone never grants access to a private user conversation.
 * Estate managers may also access conversations attached to an organisation
 * they own or actively belong to.
 */
export async function canAccessConversation(user: ConversationAccessUser, conversation: ConversationAccessRecord): Promise<boolean> {
  const roleParticipant = parseConversationParticipants(conversation.participants).some((participant) =>
    participant.userId === user.id && participant.role === user.role
  );
  if (roleParticipant) return true;

  if (user.role === 'landlord' && conversation.landlordId === user.id) return true;
  if (user.role === 'tenant' && conversation.tenantId === user.id) return true;
  if (user.role === 'agent' && conversation.agentId === user.id) return true;

  if (conversation.bookingId) {
    const booking = await prisma.booking.findUnique({
      where: { id: conversation.bookingId },
      select: {
        guestId: true,
        listing: {
          select: {
            id: true,
            ownerId: true,
            propertyId: true,
            orgListings: { select: { orgId: true } },
          },
        },
      },
    });
    if (booking) {
      if (user.role === 'tenant' && booking.guestId === user.id) return true;
      if (user.role === 'landlord' && booking.listing.ownerId === user.id) return true;
      if (user.role === 'agent' && await hasAgentAccessToListing(
        user.id,
        booking.listing.id,
        'manage_shortlets', 'manage_shortlet_bookings', 'manage_bookings', 'edit_listings', 'add_listings',
      )) return true;
      if (user.role === 'estate_manager') {
        const scoped = await Promise.all(booking.listing.orgListings.map((row) =>
          canEstateManagerAccessListing(user.id, row.orgId, booking.listing.id, booking.listing.propertyId)
        ));
        if (scoped.some(Boolean)) return true;
      }
    }
  }

  if (user.role === 'estate_manager' && conversation.orgId) {
    return canEstateManagerAccessListing(
      user.id,
      conversation.orgId,
      conversation.listingId || '',
      conversation.propertyId,
    );
  }

  return false;
}
