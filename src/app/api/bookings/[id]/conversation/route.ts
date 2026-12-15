import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { canEstateManagerAccessListing } from '@/lib/conversation-access';
import { hasAgentAccessToListing } from '@/lib/agent-access';
import { prisma } from '@/lib/prisma';

const shortletPermissions = [
  'manage_shortlets',
  'manage_shortlet_bookings',
  'manage_bookings',
  'edit_listings',
  'add_listings',
];

type RouteProps = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: RouteProps) {
  const authResult = await withAuth(request, ['tenant', 'landlord', 'agent', 'estate_manager']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  const { id: bookingId } = await params;

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: {
      id: true,
      guestId: true,
      checkIn: true,
      checkOut: true,
      status: true,
      listing: {
        select: {
          id: true,
          title: true,
          ownerId: true,
          agentId: true,
          propertyId: true,
          listingType: true,
          orgListings: { select: { orgId: true } },
        },
      },
    },
  });
  if (!booking || booking.listing.listingType !== 'short_let') {
    return NextResponse.json({ error: 'Reservation not found.' }, { status: 404 });
  }

  let contactId: string | null = null;
  let organisationId: string | null = null;
  if (user.role === 'tenant') {
    if (booking.guestId !== user.id) return NextResponse.json({ error: 'This is not your reservation.' }, { status: 403 });
    const host = await resolveHost(booking.listing);
    contactId = host.userId;
    organisationId = host.orgId;
    if (!contactId) return NextResponse.json({ error: 'The reservation host is unavailable for messaging.' }, { status: 409 });
  } else if (user.role === 'landlord') {
    if (booking.listing.ownerId !== user.id) return NextResponse.json({ error: 'You do not manage this reservation.' }, { status: 403 });
    contactId = booking.guestId;
  } else if (user.role === 'agent') {
    if (!await hasAgentAccessToListing(user.id, booking.listing.id, ...shortletPermissions)) {
      return NextResponse.json({ error: 'You do not have an active short-let mandate for this reservation.' }, { status: 403 });
    }
    contactId = booking.guestId;
  } else if (user.role === 'estate_manager') {
    for (const row of booking.listing.orgListings) {
      if (await canEstateManagerAccessListing(user.id, row.orgId, booking.listing.id, booking.listing.propertyId)) {
        organisationId = row.orgId;
        break;
      }
    }
    if (!organisationId) return NextResponse.json({ error: 'You do not manage this property.' }, { status: 403 });
    contactId = booking.guestId;
  }

  if (!contactId) return NextResponse.json({ error: 'A valid reservation contact could not be found.' }, { status: 409 });
  const users = await prisma.user.findMany({
    where: { id: { in: [user.id, contactId] } },
    select: { id: true, role: true },
  });
  if (users.length !== 2) return NextResponse.json({ error: 'The reservation contact is no longer available.' }, { status: 409 });
  const roleById = new Map(users.map((account) => [account.id, account.role]));
  const contactRole = roleById.get(contactId);
  const contactRoleIsValid = user.role === 'tenant'
    ? ['landlord', 'agent', 'estate_manager'].includes(contactRole ?? '')
    : contactRole === 'tenant';
  if (roleById.get(booking.guestId) !== 'tenant' || !contactRoleIsValid) {
    return NextResponse.json({ error: 'This reservation does not have an available host account for messaging.' }, { status: 409 });
  }
  const participants = [user.id, contactId].map((userId) => ({ userId, role: roleById.get(userId) ?? '' }));
  const hostId = user.role === 'tenant' ? contactId : user.id;
  const hostRole = user.role === 'tenant' ? contactRole : user.role;

  const existing = await prisma.conversation.findUnique({ where: { bookingId } });
  if (existing) {
    const missingParticipants = participants.filter((participant) =>
      !Array.isArray(existing.participants) || !existing.participants.some((entry) =>
        typeof entry === 'object' && entry !== null &&
        (entry as { userId?: unknown }).userId === participant.userId &&
        (entry as { role?: unknown }).role === participant.role
      )
    );
    if (missingParticipants.length) {
      await prisma.conversation.update({
        where: { id: existing.id },
        data: {
          participants: [...(Array.isArray(existing.participants) ? existing.participants : []), ...missingParticipants],
        },
      });
    }
    return NextResponse.json({ success: true, data: { id: existing.id }, reused: true });
  }

  const hostIsLandlord = hostRole === 'landlord';
  const hostIsAgent = hostRole === 'agent';
  const conversation = await prisma.conversation.create({
    data: {
      bookingId,
      listingId: booking.listing.id,
      propertyId: booking.listing.propertyId,
      orgId: organisationId,
      landlordId: hostIsLandlord ? hostId : booking.listing.ownerId,
      tenantId: booking.guestId,
      agentId: hostIsAgent ? hostId : null,
      participants,
      subject: `Reservation at ${booking.listing.title}`,
      lastMessageAt: new Date(),
      status: 'active',
    },
    select: { id: true },
  });

  await prisma.notification.create({
    data: {
      userId: contactId,
      type: 'message',
      title: 'Reservation conversation started',
      body: `A message thread was opened for reservation ${booking.id}.`,
      data: { messageKey: 'reservation', reference: booking.id, conversationId: conversation.id, listingId: booking.listing.id, bookingId: booking.id },
    },
  });

  return NextResponse.json({
    success: true,
    data: { id: conversation.id },
    message: `Conversation opened for reservation ${booking.id}.`,
  }, { status: 201 });
}

async function resolveHost(listing: {
  id: string;
  ownerId: string;
  agentId: string | null;
  propertyId: string | null;
  orgListings: Array<{ orgId: string }>;
}): Promise<{ userId: string; orgId: string | null }> {
  if (listing.agentId && await hasAgentAccessToListing(listing.agentId, listing.id, ...shortletPermissions)) {
    const agent = await prisma.user.findUnique({ where: { id: listing.agentId }, select: { role: true } });
    if (agent?.role === 'agent') return { userId: listing.agentId, orgId: null };
  }

  const orgIds = listing.orgListings.map((row) => row.orgId);
  if (orgIds.length) {
    const [organisations, memberships] = await Promise.all([
      prisma.organisation.findMany({ where: { id: { in: orgIds } }, select: { id: true, ownerId: true } }),
      prisma.orgMember.findMany({ where: { orgId: { in: orgIds }, status: 'active', role: 'manager', userId: { not: null } }, select: { orgId: true, userId: true } }),
    ]);
    const candidates = [
      ...organisations.map((organisation) => ({ userId: organisation.ownerId, orgId: organisation.id })),
      ...memberships.flatMap((membership) => membership.userId ? [{ userId: membership.userId, orgId: membership.orgId }] : []),
    ];
    const candidateIds = Array.from(new Set(candidates.map((candidate) => candidate.userId)));
    const managerUsers = await prisma.user.findMany({ where: { id: { in: candidateIds }, role: 'estate_manager' }, select: { id: true } });
    const managerIds = new Set(managerUsers.map((manager) => manager.id));
    for (const candidate of candidates) {
      if (managerIds.has(candidate.userId) && await canEstateManagerAccessListing(candidate.userId, candidate.orgId, listing.id, listing.propertyId)) {
        return { userId: candidate.userId, orgId: candidate.orgId };
      }
    }
  }

  const owner = await prisma.user.findUnique({ where: { id: listing.ownerId }, select: { role: true } });
  return { userId: owner?.role === 'landlord' ? listing.ownerId : '', orgId: null };
}
