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
    const currentPage = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);
    const take = Math.min(50, Math.max(1, Number.parseInt(searchParams.get('limit') || '10', 10) || 10));
    const skip = (currentPage - 1) * take;

    if (user.role === 'tenant') {
      const today = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit',
      }).format(new Date());
      const baseWhere: Prisma.BookingWhereInput = { guestId: user.id };
      const search = searchParams.get('q')?.trim();
      const propertyId = searchParams.get('propertyId');
      const paymentStatus = searchParams.get('paymentStatus');
      const checkInFrom = searchParams.get('checkInFrom');
      const checkInTo = searchParams.get('checkInTo');
      const checkOutFrom = searchParams.get('checkOutFrom');
      const checkOutTo = searchParams.get('checkOutTo');
      const requestFrom = searchParams.get('requestFrom');
      const requestTo = searchParams.get('requestTo');
      const guestCount = Number.parseInt(searchParams.get('guests') || '', 10);
      const andFilters: Prisma.BookingWhereInput[] = [];
      const createdAtFilter: { gte?: Date; lt?: Date } = {};

      if (search) {
        andFilters.push({ OR: [
          { id: { contains: search, mode: 'insensitive' } },
          { listing: { title: { contains: search, mode: 'insensitive' } } },
          { listing: { address: { contains: search, mode: 'insensitive' } } },
          { listing: { area: { contains: search, mode: 'insensitive' } } },
          { listing: { city: { contains: search, mode: 'insensitive' } } },
        ] });
      }
      if (propertyId && propertyId !== 'all') baseWhere.listingId = propertyId;
      if (paymentStatus && paymentStatus !== 'all' && ['pending', 'paid', 'failed', 'refunded'].includes(paymentStatus)) {
        baseWhere.paymentStatus = paymentStatus;
      }
      const checkIn: { gte?: string; lte?: string } = {};
      if (checkInFrom && /^\d{4}-\d{2}-\d{2}$/.test(checkInFrom)) checkIn.gte = checkInFrom;
      if (checkInTo && /^\d{4}-\d{2}-\d{2}$/.test(checkInTo)) checkIn.lte = checkInTo;
      if (Object.keys(checkIn).length) baseWhere.checkIn = checkIn;
      const checkOut: { gte?: string; lte?: string } = {};
      if (checkOutFrom && /^\d{4}-\d{2}-\d{2}$/.test(checkOutFrom)) checkOut.gte = checkOutFrom;
      if (checkOutTo && /^\d{4}-\d{2}-\d{2}$/.test(checkOutTo)) checkOut.lte = checkOutTo;
      if (Object.keys(checkOut).length) baseWhere.checkOut = checkOut;

      if (requestFrom && /^\d{4}-\d{2}-\d{2}$/.test(requestFrom)) {
        createdAtFilter.gte = new Date(`${requestFrom}T00:00:00.000Z`);
      }
      if (requestTo && /^\d{4}-\d{2}-\d{2}$/.test(requestTo)) {
        const end = new Date(`${requestTo}T00:00:00.000Z`);
        end.setUTCDate(end.getUTCDate() + 1);
        createdAtFilter.lt = end;
      }
      if (Object.keys(createdAtFilter).length) baseWhere.createdAt = createdAtFilter;
      if (Number.isInteger(guestCount) && guestCount >= 1 && guestCount <= 10) {
        andFilters.push({ OR: Array.from({ length: guestCount }, (_, index) => ({
            adults: index + 1,
            children: guestCount - index - 1,
          })) });
      }
      if (andFilters.length) baseWhere.AND = andFilters;

      const selectedStatus = searchParams.get('status') || 'all';
      const statusWhere: Prisma.BookingWhereInput = {};
      if (selectedStatus === 'pending' || selectedStatus === 'confirmed' || selectedStatus === 'completed' || selectedStatus === 'cancelled') {
        statusWhere.status = selectedStatus;
      } else if (selectedStatus === 'upcoming') {
        statusWhere.status = { in: ['confirmed', 'checked_in'] };
        statusWhere.checkIn = { gte: today };
      } else if (selectedStatus === 'ongoing') {
        statusWhere.status = { in: ['confirmed', 'checked_in'] };
        statusWhere.checkIn = { lte: today };
        statusWhere.checkOut = { gt: today };
      }
      const queryWhere: Prisma.BookingWhereInput = Object.keys(statusWhere).length
        ? { AND: [baseWhere, statusWhere] }
        : baseWhere;
      const sort = searchParams.get('sort') || 'newest';
      const orderBy: Prisma.BookingOrderByWithRelationInput[] = sort === 'oldest'
        ? [{ createdAt: 'asc' }]
        : sort === 'upcoming'
          ? [{ checkIn: 'asc' }, { createdAt: 'desc' }]
          : sort === 'updated'
            ? [{ updatedAt: 'desc' }]
            : sort === 'amount_high'
              ? [{ totalPrice: 'desc' }, { createdAt: 'desc' }]
              : sort === 'amount_low'
                ? [{ totalPrice: 'asc' }, { createdAt: 'desc' }]
                : [{ createdAt: 'desc' }];
      const reservationSelect = {
        id: true, status: true, paymentStatus: true, checkIn: true, checkOut: true,
        nights: true, adults: true, children: true, totalPrice: true, basePrice: true,
        specialRequests: true, createdAt: true, updatedAt: true, cancelledAt: true,
        transactionId: true,
        transaction: { select: { id: true, status: true, amount: true } },
        listing: {
          select: {
            id: true, title: true, address: true, area: true, city: true, state: true,
            images: { orderBy: [{ isCover: 'desc' }, { createdAt: 'asc' }], take: 1, select: { url: true } },
          },
        },
      } satisfies Prisma.BookingSelect;
      const bookingsQuery = sort === 'upcoming'
        ? (async () => {
          const upcomingWhere: Prisma.BookingWhereInput = {
            AND: [queryWhere, { status: { in: ['pending', 'confirmed', 'checked_in'] }, checkIn: { gte: today } }],
          };
          const otherWhere: Prisma.BookingWhereInput = {
            AND: [queryWhere, { OR: [{ status: { notIn: ['pending', 'confirmed', 'checked_in'] } }, { checkIn: { lt: today } }] }],
          };
          const upcomingTotal = await prisma.booking.count({ where: upcomingWhere });
          const upcomingSkip = Math.min(skip, upcomingTotal);
          const upcomingTake = Math.max(0, Math.min(take, upcomingTotal - skip));
          const upcomingRows = upcomingTake > 0 ? await prisma.booking.findMany({
            where: upcomingWhere,
            orderBy: [{ checkIn: 'asc' }, { createdAt: 'desc' }],
            skip: upcomingSkip,
            take: upcomingTake,
            select: reservationSelect,
          }) : [];
          const otherRows = upcomingRows.length < take ? await prisma.booking.findMany({
            where: otherWhere,
            orderBy: [{ checkIn: 'asc' }, { createdAt: 'desc' }],
            skip: Math.max(0, skip - upcomingTotal),
            take: take - upcomingRows.length,
            select: reservationSelect,
          }) : [];
          return [...upcomingRows, ...otherRows];
        })()
        : prisma.booking.findMany({ where: queryWhere, orderBy, skip, take, select: reservationSelect });

      const accountWhere: Prisma.BookingWhereInput = { guestId: user.id };
      const [bookings, total, groupedStatuses, upcomingCount, ongoingCount, pendingPayments, accountTotal, accountUpcoming, accountActive, properties] = await Promise.all([
        bookingsQuery,
        prisma.booking.count({ where: queryWhere }),
        prisma.booking.groupBy({ by: ['status'], where: baseWhere, _count: { _all: true } }),
        prisma.booking.count({ where: { AND: [baseWhere, { status: { in: ['confirmed', 'checked_in'] }, checkIn: { gte: today } }] } }),
        prisma.booking.count({ where: { AND: [baseWhere, { status: { in: ['confirmed', 'checked_in'] }, checkIn: { lte: today }, checkOut: { gt: today } }] } }),
        prisma.booking.count({ where: { ...accountWhere, status: { not: 'cancelled' }, paymentStatus: 'pending' } }),
        prisma.booking.count({ where: accountWhere }),
        prisma.booking.count({ where: { ...accountWhere, status: { in: ['confirmed', 'checked_in'] }, checkIn: { gte: today } } }),
        prisma.booking.count({ where: { ...accountWhere, status: { in: ['confirmed', 'checked_in'] }, checkIn: { lte: today }, checkOut: { gt: today } } }),
        prisma.booking.findMany({ where: accountWhere, distinct: ['listingId'], select: { listingId: true, listing: { select: { title: true } } } }),
      ]);

      const statusCounts = Object.fromEntries(groupedStatuses.map((row) => [row.status, row._count._all]));
      return NextResponse.json({
        bookings: bookings.map((booking) => ({
          ...booking,
          totalPrice: Number(booking.totalPrice),
          basePrice: Number(booking.basePrice),
          transaction: booking.transaction ? { ...booking.transaction, amount: Number(booking.transaction.amount) } : null,
          listing: { ...booking.listing, image: booking.listing.images[0]?.url || null },
        })),
        pagination: { page: currentPage, limit: take, total, totalPages: Math.ceil(total / take) },
        counts: {
          all: Object.values(statusCounts).reduce((sum, count) => sum + Number(count), 0),
          pending: statusCounts.pending || 0,
          confirmed: statusCounts.confirmed || 0,
          upcoming: upcomingCount,
          ongoing: ongoingCount,
          completed: statusCounts.completed || 0,
          cancelled: statusCounts.cancelled || 0,
        },
        metrics: { totalReservations: accountTotal, upcomingStays: accountUpcoming, activeStays: accountActive, pendingPayments, pendingRefunds: null },
        properties: properties.map((row) => ({ id: row.listingId, title: row.listing.title })),
      });
    }

    const where: Record<string, unknown> = {};
    if (user.role === 'landlord') {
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
