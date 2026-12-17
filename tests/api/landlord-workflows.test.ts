import { NextRequest } from 'next/server';
import { beforeEach, expect, it, vi } from 'vitest';
import { POST as changeCalendar } from '@/app/api/listings/[id]/calendar/route';
import { POST as createAgreement } from '@/app/api/agreements/route';

const db = vi.hoisted(() => ({
  listing: { findUnique: vi.fn() },
  booking: { findFirst: vi.fn() },
  calendarSlot: { upsert: vi.fn() },
  user: { findUnique: vi.fn() },
  agreement: { create: vi.fn() },
  notify: vi.fn(),
}));
vi.mock('@/lib/api-auth', () => ({
  withAuth: async () => ({ user: { id: 'owner', role: 'landlord' } }),
  errorResponse: (err: unknown) => {
    throw err;
  },
}));
vi.mock('@/lib/prisma', () => ({
  prisma: { ...db, $transaction: (fn: (tx: typeof db) => unknown) => fn(db) },
}));
vi.mock('@/lib/notification-service', () => ({
  notificationService: {
    notifyUsersForEvent: db.notify,
    shouldNotifyUser: vi.fn().mockResolvedValue(false),
  },
}));
vi.mock('@/lib/agent-access', () => ({ hasAgentAccessToListing: vi.fn() }));
vi.mock('@/lib/org-scope', () => ({ userManagesListing: vi.fn() }));

const request = (body: object) =>
  new NextRequest('http://localhost/api/', { method: 'POST', body: JSON.stringify(body) });
const night = () =>
  changeCalendar(request({ startDate: '2027-01-04', endDate: '2027-01-04', status: 'blocked' }), {
    params: Promise.resolve({ id: 'flat' }),
  });
const draft = () =>
  createAgreement(
    request({
      listingId: 'flat',
      tenantId: 'Guest@example.com',
      type: 'rental',
      startDate: '2027-01-01T00:00:00Z',
      endDate: '2028-01-01T00:00:00Z',
      rentPeriod: 'annually',
      rentAmount: 610000,
    }),
  );
beforeEach(() => {
  vi.resetAllMocks();
  db.listing.findUnique.mockResolvedValue({
    id: 'flat',
    ownerId: 'owner',
    title: 'Flat',
    owner: { id: 'owner', fullName: 'Landlord', email: 'owner@example.com' },
  });
});
it('prevents calendar and agreement actions outside the portfolio before looking up the guest', async () => {
  db.listing.findUnique.mockResolvedValue({ id: 'flat', ownerId: 'another-owner' });
  expect((await night()).status).toBe(403);
  expect((await draft()).status).toBe(403);
  expect(db.user.findUnique).not.toHaveBeenCalled();
  expect(db.calendarSlot.upsert).not.toHaveBeenCalled();
});
it('rejects a conflicting reservation even when the calendar was already open', async () => {
  db.booking.findFirst.mockResolvedValue({ id: 'booked' });
  expect((await night()).status).toBe(409);
  expect(db.calendarSlot.upsert).not.toHaveBeenCalled();
});
it('uses a checkout-exclusive booking check for blocking one night', async () => {
  expect((await night()).status).toBe(201);
  expect(db.booking.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({
      where: {
        listingId: 'flat',
        status: { not: 'cancelled' },
        checkIn: { lte: '2027-01-04' },
        checkOut: { gt: '2027-01-04' },
      },
    }),
  );
  expect(db.calendarSlot.upsert).toHaveBeenCalledTimes(1);
});
it('uses the resolved tenant ID for both the draft and its notification', async () => {
  db.user.findUnique.mockResolvedValue({
    role: 'tenant',
    id: 'tenant-id',
    email: 'guest@example.com',
    fullName: 'Guest',
  });
  db.agreement.create.mockResolvedValue({
    id: 'lease',
    type: 'rental',
    startDate: new Date('2027-01-01T00:00:00Z'),
    endDate: new Date('2028-01-01T00:00:00Z'),
    rentAmount: 610000,
    listing: { title: 'Flat' },
    tenant: { id: 'tenant-id', fullName: 'Guest', email: 'guest@example.com' },
    landlord: { id: 'owner', fullName: 'Landlord', email: 'owner@example.com' },
  });
  db.notify.mockResolvedValue(undefined);
  expect((await draft()).status).toBe(201);
  expect(db.user.findUnique).toHaveBeenCalledWith(
    expect.objectContaining({ where: { email: 'guest@example.com' } }),
  );
  expect(db.agreement.create.mock.calls[0][0].data.tenantId).toBe('tenant-id');
  expect(db.notify.mock.calls[0][0].userIds).toEqual(['tenant-id']);
});
