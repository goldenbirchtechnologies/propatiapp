import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/listings/[id]/route';

const actor = vi.hoisted(() => vi.fn());
const db = vi.hoisted(() => ({
  listing: { findUnique: vi.fn(), update: vi.fn(), findMany: vi.fn() },
  application: { findFirst: vi.fn() }, agreement: { findFirst: vi.fn() },
  savedListing: { findUnique: vi.fn() },
}));
vi.mock('@/lib/prisma', () => ({ prisma: db }));
vi.mock('@/lib/auth', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()), getCurrentUser: actor,
}));

const id = 'c123456789012345678901234';
const applicationId = 'c987654321098765432109876';
const listing = {
  id, listingType: 'rent', title: 'Garden apartment', description: 'Two bedrooms and a private garden near the city centre.',
  address: '14 Palm Street', state: 'Lagos', area: 'Lekki', propertyType: 'apartment',
  price: 500000, pricePeriod: 'year', status: 'active', images: [], marketingListings: [],
  ownerId: 'owner', owner: { fullName: 'Owner', phone: '08000000000' },
};
const read = () => GET(
  new NextRequest('http://localhost/api/listings/' + id + '?tenantId=other&applicationId=other'),
  { params: Promise.resolve({ id }) },
);

describe('listing links in public responses', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    db.listing.findUnique.mockResolvedValue(listing);
    db.listing.update.mockResolvedValue({});
    actor.mockResolvedValue({ id: 'tenant', role: 'tenant' });
  });

  it('does not carry an authenticated response across to a guest', async () => {
    db.application.findFirst.mockResolvedValue({ id: applicationId });
    const mine = await read();
    expect(mine.status).toBe(200);
    expect(mine.headers.get('cache-control')).toBe('private, no-store');
    expect((await mine.json()).data.workspaceLinks).toEqual({ application: '/dashboard/tenant/applications/' + applicationId });
    expect(db.application.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { tenantId: 'tenant', listingId: id, status: { not: 'withdrawn' } },
    }));
    actor.mockResolvedValue(null);
    const guest = await read();
    expect(guest.status).toBe(200);
    expect(guest.headers.get('cache-control')).toBe('private, no-store');
    expect((await guest.json()).data.workspaceLinks).toEqual({});
    expect(db.application.findFirst).toHaveBeenCalledTimes(1);
    expect(db.agreement.findFirst).toHaveBeenCalledTimes(1);
  });

  it.each([[{ status: 'draft' }, 403], [{ description: '' }, 404]] as const)(
    'checks publication before looking up personal records for %j', async (changes, status) => {
      db.listing.findUnique.mockResolvedValue({ ...listing, ...changes });
      expect((await read()).status).toBe(status);
      expect(db.application.findFirst).not.toHaveBeenCalled();
      expect(db.agreement.findFirst).not.toHaveBeenCalled();
    },
  );

  it('lists only published rental options from the same property without exposing inventory or contacts', async () => {
    actor.mockResolvedValue(null);
    db.listing.findUnique.mockResolvedValue({
      ...listing, propertyId: 'building', unit: { listingId: 'parent' }, _count: { units: 3 },
    });
    db.listing.findMany.mockResolvedValue([
      { ...listing, id: 'other', marketingListings: [{ title: 'Top floor flat', price: 750000 }] },
      { ...listing, id: 'incomplete', description: '' },
    ]);
    const { data } = await (await read()).json();
    expect(db.listing.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        status: 'active', listingType: 'rent', id: { not: id },
        OR: [{ propertyId: 'building' }, { unit: { listingId: 'parent' } }],
      }),
    }));
    expect(data.rentalUnits).toEqual([{ id: 'other', title: 'Top floor flat', price: 750000, pricePeriod: 'year' }]);
    expect(data).not.toHaveProperty('unit');
    expect(data).not.toHaveProperty('_count');
  });

  it('avoids an inventory query for standalone rentals', async () => {
    actor.mockResolvedValue(null);
    const { data } = await (await read()).json();
    expect(data).not.toHaveProperty('rentalUnits');
    expect(db.listing.findMany).not.toHaveBeenCalled();
  });
});
