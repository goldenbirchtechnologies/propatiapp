import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { withAuth, errorResponse } from '@/lib/api-auth';
import { getEstateManagerOrganizationIds } from '@/lib/shortlet-management';
import { quoteShortletStay } from '@/lib/shortlet-availability';

const reservationSchema = z.object({
  listingId: z.string().cuid(),
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  guestEmail: z.string().email(),
  guestName: z.string().trim().min(2).max(100).optional(),
  guestPhone: z.string().trim().max(30).optional(),
  adults: z.number().int().min(1).max(50).default(1),
  children: z.number().int().min(0).max(50).default(0),
  specialRequests: z.string().max(2000).optional(),
}).refine((value) => value.checkOut > value.checkIn, { message: 'Check-out must be after check-in.', path: ['checkOut'] });

class ReservationConflict extends Error {}

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request, ['estate_manager', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const input = reservationSchema.parse(await request.json());
    const organizations = user.role === 'admin' ? [] : await getEstateManagerOrganizationIds(user.id);
    const listing = await prisma.listing.findFirst({
      where: {
        id: input.listingId,
        listingType: 'short_let',
        ...(user.role === 'admin' ? {} : {
          OR: [
            { ownerId: user.id },
            { orgListings: { some: { orgId: { in: organizations.map((organization) => organization.id) } } } },
          ],
        }),
      },
      select: { id: true },
    });
    if (!listing) return NextResponse.json({ error: 'You do not have access to this shortlet property.' }, { status: 403 });

    const guest = await prisma.user.findFirst({ where: { email: input.guestEmail.toLowerCase(), isActive: true }, select: { id: true, fullName: true, email: true, phone: true } });
    if (!guest) return NextResponse.json({ error: 'Guest profile not found. The email must belong to an existing Propatibox account before a manager can create a reservation.' }, { status: 422 });

    const booking = await prisma.$transaction(async (database) => {
      const quote = await quoteShortletStay(input.listingId, input.checkIn, input.checkOut, input.adults + input.children, database);
      if (!quote.ok) throw new ReservationConflict(quote.error);
      const result = await database.booking.create({
        data: {
          listingId: input.listingId,
          guestId: guest.id,
          checkIn: input.checkIn,
          checkOut: input.checkOut,
          nights: quote.nights,
          basePrice: quote.basePrice,
          totalPrice: quote.totalPrice,
          guestName: input.guestName || guest.fullName,
          guestPhone: input.guestPhone || guest.phone,
          guestEmail: guest.email,
          adults: input.adults,
          children: input.children,
          specialRequests: input.specialRequests,
          status: 'pending',
          paymentStatus: 'pending',
        },
        select: { id: true, checkIn: true, checkOut: true, nights: true, totalPrice: true, status: true },
      });
      return result;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return NextResponse.json({ booking }, { status: 201 });
  } catch (error) {
    if (error instanceof ReservationConflict) return NextResponse.json({ error: error.message }, { status: 409 });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') return NextResponse.json({ error: 'These dates were just booked. Choose another stay.' }, { status: 409 });
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues[0]?.message || 'Invalid reservation details.' }, { status: 400 });
    return errorResponse(error instanceof Error ? error.message : 'Failed to create reservation', 500);
  }
}

