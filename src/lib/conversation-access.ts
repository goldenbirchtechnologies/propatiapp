import { canEstateManagerAccessListing } from '@/lib/domains/messaging';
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

/** Organisation and reservation threads require a current manager grant even
 * when an old participant record still names the manager. */
export async function canAccessConversation(user: ConversationAccessUser, conversation: ConversationAccessRecord): Promise<boolean> {
  const roleParticipant = parseConversationParticipants(conversation.participants).some((participant) =>
    participant.userId === user.id && participant.role === user.role
  );
  const managedThread = user.role === 'estate_manager' && (conversation.orgId || conversation.bookingId);
  if (roleParticipant && !managedThread) return true;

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
        const links = booking.listing.orgListings.filter(row => !conversation.orgId || row.orgId === conversation.orgId);
        const scoped = await Promise.all(links.map(row =>
          canEstateManagerAccessListing(user.id, row.orgId, booking.listing.id)
        ));
        return scoped.some(Boolean);
      }
    }
    return false;
  }

  if (user.role === 'estate_manager' && conversation.orgId) {
    return canEstateManagerAccessListing(
      user.id,
      conversation.orgId,
      conversation.listingId ?? null,
    );
  }

  return false;
}
