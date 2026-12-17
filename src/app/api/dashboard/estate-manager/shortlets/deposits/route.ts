import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { errorResponse, withAuth } from '@/lib/api-auth';
import { requirePlan } from '@/lib/entitlements';
import { getScopedShortletListing } from '@/lib/shortlet-finance';

const depositSchema = z.object({
  bookingId: z.string().cuid(),
  amount: z.coerce.number().positive().finite().max(1000000000),
  transactionId: z.string().cuid().nullable().optional(),
});

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request, ['estate_manager', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const input = depositSchema.parse(await request.json());
    const booking = await prisma.booking.findUnique({ where: { id: input.bookingId }, select: { id: true, listingId: true, guestId: true } });
    if (!booking) return errorResponse('Reservation not found.', 404);
    const listing = await getScopedShortletListing(user.id, user.role, booking.listingId);
    if (!listing) return errorResponse('You do not have access to this shortlet reservation.', 403);
    const denied = await requirePlan(listing.orgListings[0]?.org.ownerId ?? listing.ownerId ?? user.id, 'ESTATE_GROWTH');
    if (denied) return denied;
    const existing = await prisma.shortletSecurityDeposit.findUnique({ where: { bookingId: booking.id }, select: { id: true } });
    if (existing) return errorResponse('A security deposit is already recorded for this reservation.', 409);

    const deposit = await prisma.shortletSecurityDeposit.create({
      data: {
        bookingId: booking.id,
        listingId: listing.id,
        propertyId: listing.propertyId,
        unitId: listing.unitId,
        guestId: booking.guestId,
        transactionId: input.transactionId,
        amount: new Prisma.Decimal(input.amount),
        status: 'received',
        receivedAt: new Date(),
        heldAt: new Date(),
        reconciliationStatus: 'unreconciled',
      },
      select: { id: true, amount: true, status: true, reconciliationStatus: true },
    });
    return NextResponse.json({ deposit }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return errorResponse(error.issues[0]?.message || 'Invalid deposit details.', 400);
    console.error('[shortlet-deposits] create failed:', error);
    return errorResponse('The security deposit could not be recorded.', 500);
  }
}
