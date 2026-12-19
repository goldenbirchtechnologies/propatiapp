import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { withAuth, errorResponse } from '@/lib/api-auth';
import { updateBookingSchema } from '@/lib/validators.short-let';
import { hasAgentAccessToListing } from '@/lib/agent-access';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const booking = await prisma.booking.findUnique({
      where: { id: id },
      include: {
        listing: { select: { id: true, title: true, address: true, price: true, ownerId: true, images: { where: { isCover: true }, take: 1, select: { url: true } } } },
        guest: { select: { id: true, fullName: true, email: true, phone: true } },
        transaction: true,
      },
    });

    if (!booking) return NextResponse.json({ error: 'Booking not found' }, { status: 404 });

    const isOwner = booking.listing.ownerId === user.id;
    const isGuest = booking.guestId === user.id;
    const isAssignedAgent = user.role === 'agent' && await hasAgentAccessToListing(user.id, booking.listing.id, 'manage_shortlets', 'manage_shortlet_bookings', 'manage_bookings', 'edit_listings', 'add_listings');
    if (!isOwner && !isGuest && !isAssignedAgent && user.role !== 'admin') {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    return NextResponse.json({ booking });
  } catch (error) {
    return errorResponse(error instanceof Error ? error.message : 'Failed to fetch booking', 500);
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const body = await request.json();
    const validated = updateBookingSchema.parse(body);

    if (user.role === 'tenant' && (
      validated.status !== undefined ||
      validated.paymentStatus !== undefined ||
      validated.checkedInAt !== undefined ||
      validated.checkedOutAt !== undefined
    )) {
      return NextResponse.json({ error: 'Tenants can only update reservation requests through the supported guest actions.' }, { status: 403 });
    }
    if (user.role !== 'admin' && validated.paymentStatus !== undefined) {
      return NextResponse.json({ error: 'Payment status can only be updated by the payment system or an administrator.' }, { status: 403 });
    }

    const existing = await prisma.booking.findUnique({
      where: { id: id },
      include: { listing: { select: { id: true, ownerId: true } } },
    });

    if (!existing) return NextResponse.json({ error: 'Booking not found' }, { status: 404 });

    const isOwner = existing.listing.ownerId === user.id;
    const isGuest = existing.guestId === user.id;
    const isAssignedAgent = user.role === 'agent' && await hasAgentAccessToListing(user.id, existing.listing.id, 'manage_shortlets', 'manage_shortlet_bookings', 'manage_bookings', 'edit_listings', 'add_listings');
    if (!isOwner && !isGuest && !isAssignedAgent && user.role !== 'admin') {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    if (isGuest && validated.status === 'completed' && existing.status !== 'completed') {
      return NextResponse.json({ error: 'Guests cannot mark their own stay complete.' }, { status: 403 });
    }
    if (validated.status && user.role !== 'admin' && validated.status !== existing.status) {
      const allowedTransitions: Record<string, string[]> = {
        pending: ['confirmed', 'cancelled'],
        confirmed: ['cancelled', 'completed'],
        checked_in: ['cancelled', 'completed'],
      };
      if (!allowedTransitions[existing.status]?.includes(validated.status)) {
        return NextResponse.json({ error: `A ${existing.status} booking cannot be changed to ${validated.status}.` }, { status: 409 });
      }
    }

    const booking = await prisma.booking.update({
      where: { id: id },
      data: {
        status: validated.status,
        paymentStatus: validated.paymentStatus,
        specialRequests: validated.specialRequests,
        checkedInAt: validated.checkedInAt ? new Date(validated.checkedInAt) : undefined,
        checkedOutAt: validated.checkedOutAt ? new Date(validated.checkedOutAt) : undefined,
        cancelledAt: validated.status === 'cancelled' ? new Date() : undefined,
      },
      include: {
        listing: { select: { title: true, address: true } },
        guest: { select: { fullName: true, email: true } },
      },
    });

    return NextResponse.json({ booking });
  } catch (error) {
    return errorResponse(error instanceof Error ? error.message : 'Failed to update booking', 500);
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const authResult = await withAuth(request, ['tenant']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const booking = await prisma.booking.findUnique({
      where: { id },
      select: { id: true, guestId: true, status: true, paymentStatus: true, transactionId: true },
    });

    if (!booking) return NextResponse.json({ error: 'Booking not found' }, { status: 404 });
    if (booking.guestId !== user.id) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    if (booking.status !== 'pending' || booking.paymentStatus !== 'pending' || booking.transactionId) {
      return NextResponse.json({ error: 'This reservation cannot be cancelled here. Contact the host for help.' }, { status: 409 });
    }

    const updated = await prisma.booking.updateMany({
      where: { id, guestId: user.id, status: 'pending', paymentStatus: 'pending', transactionId: null },
      data: { status: 'cancelled', cancelledAt: new Date(), cancellationReason: 'checkout_abandoned' },
    });
    if (!updated.count) return NextResponse.json({ error: 'This reservation has changed and can no longer be cancelled here.' }, { status: 409 });

    return NextResponse.json({ success: true });
  } catch (error) {
    return errorResponse(error instanceof Error ? error.message : 'Failed to cancel booking', 500);
  }
}
