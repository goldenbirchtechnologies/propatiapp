import { beforeEach, describe, expect, it, vi } from 'vitest';

var listing: ReturnType<typeof vi.fn>;
var slots: ReturnType<typeof vi.fn>;
var booking: ReturnType<typeof vi.fn>;

vi.mock('@/lib/prisma', () => {
  listing = vi.fn(); slots = vi.fn(); booking = vi.fn();
  return { prisma: { listing: { findUnique: listing }, calendarSlot: { findMany: slots }, booking: { findFirst: booking } } };
});

import { quoteShortletStay } from '@/lib/shortlet-availability';

describe('short-let availability quotes', () => {
  beforeEach(() => {
    listing.mockReset().mockResolvedValue({ status: 'active', listingType: 'short_let', price: 10000, minimumStay: 1, guestsCount: 4 });
    slots.mockReset().mockResolvedValue([]);
    booking.mockReset().mockResolvedValue(null);
  });

  it('uses actual per-date overrides in the server total', async () => {
    slots.mockResolvedValue([{ date: '2099-01-02', status: 'available', price: 15000 }]);
    await expect(quoteShortletStay('listing-1', '2099-01-01', '2099-01-03', 2)).resolves.toMatchObject({ ok: true, nights: 2, totalPrice: 25000 });
  });

  it('rejects blocked nights and overlapping bookings', async () => {
    slots.mockResolvedValue([{ date: '2099-01-02', status: 'blocked', price: null }]);
    await expect(quoteShortletStay('listing-1', '2099-01-01', '2099-01-03', 2)).resolves.toMatchObject({ ok: false });
    slots.mockResolvedValue([]);
    booking.mockResolvedValue({ id: 'existing' });
    await expect(quoteShortletStay('listing-1', '2099-01-01', '2099-01-03', 2)).resolves.toMatchObject({ ok: false });
  });
});
