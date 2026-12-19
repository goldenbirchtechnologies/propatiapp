import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { publicListingWhere } from '@/lib/public-listing';
import { reviewLength, reviewPageSize, type StayReviews } from '@/lib/stay-reviews';

type Context = { params: Promise<{ id: string }> };
const score = z.number().int().min(1).max(5);
const input = z
  .object({
    bookingId: z.string().trim().min(1).max(100),
    rating: score,
    cleanliness: score.optional(),
    accuracy: score.optional(),
    checkIn: score.optional(),
    communication: score.optional(),
    location: score.optional(),
    value: score.optional(),
    comment: z.string().trim().min(1).max(reviewLength),
  })
  .strict();

const respond = (body: unknown, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });

function completedStays(listingId: string): Prisma.BookingWhereInput {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  return {
    listingId,
    status: 'completed',
    cancelledAt: null,
    checkOut: { lte: today },
  };
}

function guestStays(listingId: string, guestId: string): Prisma.BookingWhereInput {
  return {
    ...completedStays(listingId),
    guestId,
    listing: {
      id: listingId,
      listingType: 'short_let',
      status: 'active',
      ownerId: { not: guestId },
      OR: [{ agentId: null }, { agentId: { not: guestId } }],
    },
  };
}

export async function GET(request: NextRequest, { params }: Context) {
  const { id } = await params;
  const page = Number(request.nextUrl.searchParams.get('page') ?? '1');
  if (!Number.isSafeInteger(page) || page < 1 || page > 100000) {
    return respond({ error: 'INVALID_PAGE' }, 400);
  }
  try {
    const listing = await prisma.listing.findFirst({
      where: { ...publicListingWhere, id, listingType: 'short_let' },
      select: { id: true },
    });
    if (!listing) return respond({ error: 'NOT_FOUND' }, 404);
    const viewer = await getCurrentUser();
    const where = { booking: completedStays(id) };
    const ratingCounts = prisma.shortletReview.groupBy({
      by: ['rating'],
      where,
      _count: { _all: true },
    });
    const [stats, groups, rows, eligibleStays] = await prisma.$transaction(
      [
        prisma.shortletReview.aggregate({
          where,
          _count: true,
          _avg: {
            rating: true,
            cleanliness: true,
            accuracy: true,
            checkIn: true,
            communication: true,
            location: true,
            value: true,
          },
        }),
        ratingCounts,
        prisma.shortletReview.findMany({
          where,
          take: reviewPageSize,
          skip: (page - 1) * reviewPageSize,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: {
            id: true,
            rating: true,
            comment: true,
            createdAt: true,
            booking: { select: { nights: true, guest: { select: { fullName: true } } } },
          },
        }),
        prisma.booking.findMany({
          where: viewer ? { ...guestStays(id, viewer.id), review: null } : { id: { in: [] } },
          select: { id: true, checkIn: true, checkOut: true },
          orderBy: { checkOut: 'desc' },
        }),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
    );
    const { rating: average, ...categories } = stats._avg;
    const distribution = [0, 0, 0, 0, 0];
    for (const group of groups) distribution[group.rating - 1] = group._count._all;
    return respond({
      count: stats._count,
      average,
      categories,
      distribution,
      eligibleStays,
      reviews: rows.map(({ booking, createdAt, ...review }) => {
        const name = booking.guest.fullName.trim().split(/\s+/)[0];
        return {
          ...review,
          createdAt: createdAt.toISOString(),
          nights: booking.nights,
          firstName: /[@\d]/.test(name) ? '' : name,
        };
      }),
    } satisfies StayReviews);
  } catch {
    return respond({ error: 'REVIEWS_UNAVAILABLE' }, 503);
  }
}

export async function POST(request: NextRequest, { params }: Context) {
  // A manager may reserve for an existing account of any role. Only the actual guest can review.
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return respond({ error: 'INVALID_REVIEW' }, 400);
  const { bookingId, ...review } = parsed.data;
  try {
    return await prisma.$transaction(
      async (tx) => {
        const booking = await tx.booking.findFirst({
          where: { ...guestStays(id, auth.user.id), id: bookingId },
          select: { id: true, review: { select: { id: true } } },
        });
        if (!booking) return respond({ error: 'STAY_REQUIRED' }, 403);
        if (booking.review) return respond({ error: 'ALREADY_REVIEWED' }, 409);
        const created = await tx.shortletReview.create({
          data: { ...review, bookingId: booking.id },
          select: { id: true },
        });
        return respond(created, 201);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') return respond({ error: 'ALREADY_REVIEWED' }, 409);
      if (error.code === 'P2034') return respond({ error: 'STAY_CHANGED' }, 409);
    }
    return respond({ error: 'REVIEW_UNAVAILABLE' }, 503);
  }
}
