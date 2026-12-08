import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { withAuth, errorResponse } from '@/lib/api-auth';
import { createBookingSchema } from '@/lib/validators.short-let';
import { getAgentShortletListingIds } from '@/lib/agent-access';
import { quoteShortletStay } from '@/lib/shortlet-availability';

class AvailabilityConflict extends Error {}

export async function GET(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const searchParams = request.nextUrl.searchParams;
    const { page, limit } = Object.fromEntries(searchParams.entries());
    const currentPage = Number(page) || 1;
    const take = Number(limit) || 20;
    const skip = Math.max(currentPage - 1, 0) * take;

    const where: Record<string, unknown> = {};
    if (user.role === 'tenant') {
      where.guestId = user.id;
    } else if (user.role === 'landlord') {
      where.listing = { ownerId: user.id };
    } else if (user.role === 'agent') {
      where.listingId = { in: await getAgentShortletListingIds(user.id) };
    } else if (user.role !== 'admin') {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    const status = searchParams.get('status');
    if (status) where.status = status;

    const [bookings, total] = await Promise.all([
      prisma.booking.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: {
          listing: { select: { id: true, title: true, address: true, price: true, images: { where: { isCover: true }, take: 1, select: { url: true } } } },
          guest: { select: { id: true, fullName: true, email: true, phone: true } },
        },
      }),
      prisma.booking.count({ where }),
    ]);

    return NextResponse.json({
      bookings,
      pagination: { page: currentPage, limit: take, total, totalPages: Math.ceil(total / take) },
    });
  } catch (error) {
    return errorResponse(error instanceof Error ? error.message : 'Failed to fetch bookings', 500);
  }
}

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const body = await request.json();
    const validated = createBookingSchema.parse(body);

    if (user.role !== 'tenant' && user.role !== 'admin') {
      return NextResponse.json({ error: 'Only tenants can create bookings' }, { status: 403 });
    }

    const listing = await prisma.listing.findUnique({
      where: { id: validated.listingId },
      select: { id: true, ownerId: true, price: true, listingType: true, status: true, minimumStay: true, guestsCount: true },
    });

    if (!listing) return NextResponse.json({ error: 'Listing not found' }, { status: 404 });
    if (listing.status !== 'active') return NextResponse.json({ error: 'Listing is not active' }, { status: 400 });
    if (listing.listingType !== 'short_let') return NextResponse.json({ error: 'Bookings are only available for shortlet listings' }, { status: 400 });

    const checkIn = new Date(validated.checkIn);
    const checkOut = new Date(validated.checkOut);
    const nights = Math.ceil((checkOut.getTime() - checkIn.getTime()) / (1000 * 60 * 60 * 24));

    if (nights <= 0) return NextResponse.json({ error: 'Invalid stay duration' }, { status: 400 });
    if (checkIn.toISOString().slice(0, 10) < new Date().toISOString().slice(0, 10)) return NextResponse.json({ error: 'Check-in must be a future date' }, { status: 400 });
    if (listing.minimumStay && nights < listing.minimumStay) return NextResponse.json({ error: `Minimum stay is ${listing.minimumStay} nights` }, { status: 400 });
    if (listing.guestsCount && validated.adults + validated.children > listing.guestsCount) return NextResponse.json({ error: `This listing allows up to ${listing.guestsCount} guests` }, { status: 400 });

    const blocked = await prisma.calendarSlot.findFirst({ where: { listingId: validated.listingId, date: { gte: validated.checkIn, lt: validated.checkOut }, status: 'blocked' } });
    if (blocked) return NextResponse.json({ error: 'Selected dates include an unavailable day' }, { status: 409 });

    // Check overlap with existing bookings
    const overlap = await prisma.booking.findFirst({
      where: {
        listingId: validated.listingId,
        status: { not: 'cancelled' },
        OR: [
        { checkIn: { lt: checkOut.toISOString().slice(0, 10) }, checkOut: { gt: checkIn.toISOString().slice(0, 10) } },
        ],
      },
    });

    if (overlap) {
      return NextResponse.json({ error: 'Selected dates overlap with an existing booking' }, { status: 409 });
    }

    const booking = await prisma.$transaction(async (database) => {
      const quote = await quoteShortletStay(validated.listingId, validated.checkIn, validated.checkOut, validated.adults + validated.children, database);
      if (!quote.ok) throw new AvailabilityConflict(quote.error);
      return database.booking.create({
        data: {
          listingId: validated.listingId,
          guestId: user.id,
          checkIn: validated.checkIn,
          checkOut: validated.checkOut,
          nights,
          basePrice: quote.basePrice,
          totalPrice: quote.totalPrice,
          guestName: validated.guestName,
          guestPhone: validated.guestPhone,
          guestEmail: validated.guestEmail,
          adults: validated.adults,
          children: validated.children,
          specialRequests: validated.specialRequests,
        },
        include: {
          listing: { select: { title: true, address: true, images: { where: { isCover: true }, take: 1, select: { url: true } } } },
        },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return NextResponse.json({ booking }, { status: 201 });
  } catch (error) {
    if (error instanceof AvailabilityConflict) return NextResponse.json({ error: error.message }, { status: 409 });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') return NextResponse.json({ error: 'These dates were just booked. Choose another stay.' }, { status: 409 });
    return errorResponse(error instanceof Error ? error.message : 'Failed to create booking', 500);
  }
}
