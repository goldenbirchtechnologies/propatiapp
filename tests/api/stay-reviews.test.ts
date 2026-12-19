import { NextRequest, NextResponse } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from '@/app/api/listings/[id]/reviews/route';
import { PATCH as updateBooking } from '@/app/api/bookings/[id]/route';
import { PATCH as manageBooking } from '@/app/api/dashboard/estate-manager/shortlets/bookings/[id]/route';

const db = vi.hoisted(() => ({
  listing: { findFirst: vi.fn() },
  booking: { findFirst: vi.fn(), findMany: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
  shortletReview: { aggregate: vi.fn(), groupBy: vi.fn(), findMany: vi.fn(), create: vi.fn() },
  $transaction: vi.fn(),
}));
const auth = vi.hoisted(() => ({ getCurrentUser: vi.fn(), withAuth: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: db }));
vi.mock('@/lib/auth', () => ({ getCurrentUser: auth.getCurrentUser }));
vi.mock('@/lib/api-auth', () => ({ withAuth: auth.withAuth, errorResponse: vi.fn() }));
vi.mock('@/lib/agent-access', () => ({ hasAgentAccessToListing: vi.fn() }));
vi.mock('@/lib/entitlements', () => ({ requirePlan: vi.fn() }));
vi.mock('@/lib/shortlet-management', () => ({ getEstateManagerOrganizationIds: vi.fn() }));

const ctx = { params: Promise.resolve({ id: 'shortlet' }) };
const url = 'https://example.test/api/listings/shortlet/reviews';
const guest = { id: 'guest', role: 'tenant' };
const review = { bookingId: 'stay', rating: 4, cleanliness: 5, comment: 'Quiet room.' };
const post = (body: unknown) =>
  POST(new NextRequest(url, { method: 'POST', body: JSON.stringify(body) }), ctx);
const validStay = {
  listingId: 'shortlet',
  status: 'completed',
  cancelledAt: null,
  checkOut: { lte: '2026-01-04' },
};
const guestStay = {
  ...validStay,
  guestId: 'guest',
  listing: {
    id: 'shortlet',
    listingType: 'short_let',
    status: 'active',
    ownerId: { not: 'guest' },
    OR: [{ agentId: null }, { agentId: { not: 'guest' } }],
  },
};

describe('shortlet reviews', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-01-03T23:30:00Z'));
    auth.withAuth.mockResolvedValue({ user: guest });
    auth.getCurrentUser.mockResolvedValue(guest);
    db.$transaction.mockImplementation((work) =>
      typeof work === 'function' ? work(db) : Promise.all(work)
    );
    db.listing.findFirst.mockResolvedValue({ id: 'shortlet' });
    db.booking.findFirst.mockResolvedValue({ id: 'stay', review: null });
    db.booking.findMany.mockResolvedValue([]);
    db.shortletReview.create.mockResolvedValue({ id: 'saved' });
    db.shortletReview.aggregate.mockResolvedValue({
      _count: 7,
      _avg: { rating: 4.29, cleanliness: 5, checkIn: null },
    });
    db.shortletReview.groupBy.mockResolvedValue([
      { rating: 5, _count: { _all: 2 } },
      { rating: 4, _count: { _all: 5 } },
    ]);
    db.shortletReview.findMany.mockResolvedValue([
      {
        id: 'saved',
        rating: 4,
        comment: 'Quiet room.',
        createdAt: new Date(),
        booking: { guest: { fullName: 'Ada Eze' }, nights: 3 },
      },
    ]);
  });
  afterEach(() => vi.useRealTimers());

  it('publishes only for the authenticated guest of this completed stay, using Lagos checkout dates', async () => {
    const res = await post({ ...review, comment: '  Quiet room.  ' });
    expect(res.status).toBe(201);
    expect(db.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: 'Serializable',
    });
    expect(db.booking.findFirst.mock.calls[0][0].where).toEqual({ id: 'stay', ...guestStay });
    expect(db.shortletReview.create.mock.calls[0][0].data).toEqual(review);
  });
  it('rejects signed-out visitors before accessing bookings', async () => {
    auth.withAuth.mockResolvedValue(NextResponse.json({}, { status: 401 }));
    expect((await post(review)).status).toBe(401);
    expect(db.$transaction).not.toHaveBeenCalled();
  });
  it('refuses ineligible and previously reviewed stays', async () => {
    db.booking.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'stay', review: { id: 'saved' } });
    expect((await post(review)).status).toBe(403);
    expect((await post(review)).status).toBe(409);
    expect(db.shortletReview.create).not.toHaveBeenCalled();
  });
  it.each([
    { rating: 6 },
    { rating: 0 },
    { value: 1.5 },
    { communication: '5' },
    { comment: ' ' },
    { comment: 'x'.repeat(2001) },
    { guestId: 'someone' },
    { bookingId: '' },
  ])('rejects invalid scores, text and spoofed fields (case %#)', async (fields) => {
    expect((await post({ ...review, ...fields })).status).toBe(400);
    expect(db.$transaction).not.toHaveBeenCalled();
  });
  it('returns public aggregates and a paginated, redacted comment without a booking identifier', async () => {
    auth.getCurrentUser.mockResolvedValue(null);
    const response = await GET(new NextRequest(url + '?page=2'), ctx);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(await response.json()).toEqual({
      count: 7,
      average: 4.29,
      categories: { cleanliness: 5, checkIn: null },
      distribution: [0, 0, 0, 5, 2],
      eligibleStays: [],
      reviews: [
        {
          id: 'saved',
          rating: 4,
          comment: 'Quiet room.',
          createdAt: new Date().toISOString(),
          firstName: 'Ada',
          nights: 3,
        },
      ],
    });
    for (const query of [
      db.shortletReview.aggregate,
      db.shortletReview.groupBy,
      db.shortletReview.findMany,
    ]) {
      expect(query.mock.calls[0][0].where).toEqual({ booking: validStay });
    }
    expect(db.shortletReview.findMany.mock.calls[0][0]).toMatchObject({ skip: 6, take: 6 });
  });
  it('only offers unreviewed stays belonging to the viewer', async () => {
    const stays = [{ id: 'stay', checkIn: '2026-01-01', checkOut: '2026-01-04' }];
    db.booking.findMany.mockResolvedValue(stays);
    const response = await GET(new NextRequest(url), ctx);
    expect((await response.json()).eligibleStays).toEqual(stays);
    expect(db.booking.findMany.mock.calls[0][0].where).toEqual({ ...guestStay, review: null });
  });
  it('restricts reads to public shortlets and validates page numbers', async () => {
    db.listing.findFirst.mockResolvedValue(null);
    expect((await GET(new NextRequest(url + '?page=-1'), ctx)).status).toBe(400);
    expect((await GET(new NextRequest(url), ctx)).status).toBe(404);
    expect(db.listing.findFirst.mock.calls[0][0].where).toMatchObject({
      id: 'shortlet',
      status: 'active',
      listingType: 'short_let',
    });
    expect(db.$transaction).not.toHaveBeenCalled();
  });
  it.each([updateBooking, manageBooking])(
    'blocks guests with management privileges from certifying their own stay (route %#)',
    async (handler) => {
      auth.withAuth.mockResolvedValue({ user: { id: guest.id, role: 'admin' } });
      db.booking.findUnique.mockResolvedValue({
        id: 'stay',
        status: 'checked_out',
        guestId: 'guest',
        listing: { id: 'shortlet', ownerId: 'owner', orgListings: [] },
      });
      const request = new NextRequest('https://example.test/api/bookings/stay', {
        method: 'PATCH',
        body: JSON.stringify({ status: 'completed' }),
      });
      expect((await handler(request, { params: Promise.resolve({ id: 'stay' }) })).status).toBe(
        403
      );
      expect(db.booking.update).not.toHaveBeenCalled();
      expect(db.$transaction).not.toHaveBeenCalled();
    }
  );
});
