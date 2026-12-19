import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/bookings/route';
import { listingSearch } from '@/lib/domains/listings';
import { listingFilterSchema } from '@/lib/validators';
import { stayWindow } from '@/lib/domains/shortlets';

const db = vi.hoisted(() => ({
  listing: { findUnique: vi.fn() },
  calendarSlot: { findMany: vi.fn() },
  booking: { findFirst: vi.fn(), create: vi.fn() },
  $transaction: vi.fn(),
}));
const auth = vi.hoisted(() => vi.fn());
vi.mock('@/lib/prisma', () => ({ prisma: db }));
vi.mock('@/lib/api-auth', () => ({ withAuth: auth, errorResponse: vi.fn() }));

const stay = { listingId: 'c123456789012345678901235', checkIn: '2099-01-01', checkOut: '2099-01-03' };
const request = (body = stay) => new NextRequest('https://example.test/api/bookings', {
  method: 'POST', body: JSON.stringify(body),
});

describe('shortlet discovery and reservations', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    auth.mockResolvedValue({ user: { id: 'guest', role: 'tenant' } });
    db.listing.findUnique.mockResolvedValue({ listingType: 'short_let', status: 'active', price: 10000, minimumStay: 1, guestsCount: 4 });
    db.$transaction.mockImplementation(callback => callback(db));
    db.booking.findFirst.mockResolvedValue(null);
    db.booking.create.mockResolvedValue({ id: 'confirmed' });
    db.calendarSlot.findMany.mockResolvedValue([{ date: stay.checkIn, status: 'available', price: 15000 }]);
  });

  it('uses the same checkout boundary for discovery and the serializable quote', async () => {
    const search = listingSearch(listingFilterSchema.parse({ ...stay, listingType: 'short_let' }));
    if (!search.ok) throw new Error(search.error);
    expect((await POST(request())).status).toBe(201);
    expect(auth).toHaveBeenCalledWith(expect.anything(), ['tenant', 'admin']);
    expect(db.$transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: 'Serializable' });
    const dates = { gte: stay.checkIn, lt: stay.checkOut };
    const overlap = { checkIn: { lt: stay.checkOut }, checkOut: { gt: stay.checkIn }, status: { not: 'cancelled' } };
    expect(search.where.calendarSlots).toEqual({ none: { date: dates, status: { not: 'available' } } });
    expect(search.where.bookings).toEqual({ none: overlap });
    expect(search.where.AND).toContainEqual({ OR: [{ minimumStay: null }, { minimumStay: { lte: 2 } }] });
    expect(db.booking.findFirst.mock.calls[0][0].where).toEqual({ listingId: stay.listingId, ...overlap });
    expect(db.calendarSlot.findMany.mock.calls[0][0].where.date).toEqual(dates);
    expect(db.booking.create.mock.calls[0][0].data).toMatchObject({ ...stay, guestId: 'guest', nights: 2, totalPrice: 25000 });
  });

  it('stops a conflicting reservation inside the transaction', async () => {
    db.booking.findFirst.mockResolvedValue({ id: 'other' });
    expect((await POST(request())).status).toBe(409);
    expect(db.booking.create).not.toHaveBeenCalled();
  });

  it.each([
    ['2099-02-30', '2099-03-04'], ['2099-01-01', '2100-01-02'], ['2099-01-01', '2099-01-01'],
  ])('rejects invalid calendar days and durations from %s to %s', async (checkIn, checkOut) => {
    expect((await POST(request({ ...stay, checkIn, checkOut }))).status).toBe(400);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('accepts leap day and allows same-day check-in for exactly 365 nights', () => {
    const now = new Date('2028-02-29T22:00:00Z');
    expect(stayWindow('2028-02-29', '2029-02-28', now)).toMatchObject({ ok: true, nights: 365 });
    expect(stayWindow('2028-02-28', '2028-03-01', now).ok).toBe(false);
  });
});
