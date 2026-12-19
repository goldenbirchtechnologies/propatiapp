import { beforeEach, describe, expect, it, vi } from 'vitest';
import { accountDestinations, listingWorkspaceLinks, publicSaleForEstimate } from '@/lib/portal-context';
import { getRoleRedirectPath } from '@/lib/auth';
import { isRecordId } from '@/lib/record-id';
import { safeAuthDestination } from '@/lib/urls';
import { listingIntent, listingOrigin, listingPath, searchContext } from '@/components/properties/discovery-links';
import { listingParams, readFilters } from '@/components/properties/marketplace';
import { listingSearch } from '@/lib/domains/listings';
import { listingFilterSchema } from '@/lib/validators';

const db = vi.hoisted(() => ({
  property: { findFirst: vi.fn() }, listing: { findFirst: vi.fn() },
  application: { findFirst: vi.fn() }, agreement: { findFirst: vi.fn() }, booking: { findFirst: vi.fn() },
}));
vi.mock('@/lib/prisma', () => ({ prisma: db }));

const listingId = 'c123456789012345678901234';
const resourceId = '3870545d-72e6-4b7c-b5a6-157a26a06412';
const listing = { id: listingId, ownerId: 'owner', listingType: 'rent' } as const;
const tenant = { id: 'tenant', role: 'tenant' } as const;
const landlord = { id: 'owner', role: 'landlord' } as const;

beforeEach(() => { vi.resetAllMocks(); });

describe('workspace links from the authenticated listing read', () => {
  it.each(['landlord', 'agent', 'estate_manager', 'tenant', 'admin'] as const)('uses the existing redirect authority for %s', role => {
    const paths = accountDestinations(role);
    expect(paths.dashboard).toBe(getRoleRedirectPath(role));
    expect(paths.profile).toBe(paths.dashboard + '/profile');
    if (role === 'tenant' || role === 'admin') expect(paths.create).toBeUndefined();
  });

  it('never looks up another account’s records for a guest, unrelated owner or platform admin', async () => {
    for (const viewer of [null, { ...landlord, id: 'other' }, { id: 'staff', role: 'admin' as const }]) {
      expect(await listingWorkspaceLinks(viewer, listing)).toEqual({});
    }
    Object.values(db).forEach(model => expect(model.findFirst).not.toHaveBeenCalled());
  });

  it('scopes both tenant queries and omits a malformed result', async () => {
    db.application.findFirst.mockResolvedValue({ id: resourceId });
    db.agreement.findFirst.mockResolvedValue({ id: '../wrong' });
    expect(await listingWorkspaceLinks(tenant, listing)).toEqual({ application: '/dashboard/tenant/applications/' + resourceId });
    for (const model of [db.application, db.agreement]) {
      expect(model.findFirst.mock.calls[0][0]).toMatchObject({ where: { listingId, tenantId: tenant.id }, select: { id: true } });
    }
    expect(db.agreement.findFirst.mock.calls[0][0].where.status.in).not.toContain('draft');
    db.agreement.findFirst.mockResolvedValue({ id: resourceId });
    expect((await listingWorkspaceLinks(tenant, listing)).agreement).toBe('/dashboard/tenant/agreements/' + resourceId);
  });

  it('checks both the guest and the listing when continuing a reservation', async () => {
    db.booking.findFirst.mockResolvedValue({ id: resourceId });
    const links = await listingWorkspaceLinks(tenant, { ...listing, listingType: 'short_let' });
    expect(db.booking.findFirst.mock.calls[0][0].where).toMatchObject({ listingId, guestId: tenant.id });
    expect(links).toEqual({ reservation: '/dashboard/tenant/reservations/' + resourceId });
    expect(db.application.findFirst).not.toHaveBeenCalled();
  });

  it('checks property ownership and its listing or space relationship', async () => {
    db.property.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: resourceId });
    expect(await listingWorkspaceLinks(landlord, listing)).toEqual({});
    expect(await listingWorkspaceLinks(landlord, listing)).toEqual({ property: '/dashboard/landlord/properties/' + resourceId });
    expect(db.property.findFirst.mock.calls[0][0].where).toMatchObject({
      ownerId: landlord.id,
      OR: [{ listings: { some: { id: listingId } } }, { spaces: { some: { listings: { some: { id: listingId } } } } }],
    });
  });
});

describe('sale estimate', () => {
  it.each(['../../dashboard', 'c1234567/other', 'invalid', 'c123456789?x=1', undefined, [listingId]].map(id => ({ id })))(
    'does not query malformed or repeated IDs %j', async ({ id }) => {
      expect(isRecordId(id)).toBe(false);
      expect(await publicSaleForEstimate(id)).toBeNull();
      expect(db.listing.findFirst).not.toHaveBeenCalled();
    },
  );

  it('reads the current approved asking price and returns no contact data', async () => {
    const record = {
      id: listingId, title: 'Sunlit house', description: 'A bright three-bedroom house with a private garden.',
      area: 'Lekki', address: '12 Marina Street', state: 'Lagos', price: 25000000, propertyType: 'house',
      listingType: 'sale', owner: { fullName: 'Owner', email: 'owner@example.test' },
      marketingListings: [{ price: 34000000, title: 'Seaside home' }],
    };
    db.listing.findFirst.mockResolvedValueOnce(record).mockResolvedValueOnce({ ...record, description: null });
    expect(await publicSaleForEstimate(listingId)).toEqual({ id: listingId, title: 'Seaside home', price: 34000000 });
    expect(db.listing.findFirst.mock.calls[0][0]).toMatchObject({
      where: { id: listingId, listingType: 'sale', status: 'active', price: { gt: 0 } },
      select: { marketingListings: { where: { status: 'published', approvalStatus: 'approved' } } },
    });
    expect(await publicSaleForEstimate(listingId)).toBeNull();
  });
});

describe('public discovery handoff', () => {
  it('restores filters and pagination through listing and authentication without accepting a redirect or resource ID', () => {
    const query = new URLSearchParams('location=Abuja&pricePeriod=month&availability=now&sort=newest&page=3&applicationId=other&role=admin&returnTo=//invalid.test');
    const href = listingPath(listingId, searchContext('rent', query));
    const url = new URL(safeAuthDestination(href, '/dashboard'), 'https://propati.ng');
    expect(url.pathname).toBe('/listings/' + listingId);
    const back = listingOrigin('rent', url.searchParams).href;
    expect(back).toBe('/rentals?location=Abuja&pricePeriod=month&availability=now&sort=newest&page=3');
    expect(listingOrigin('sale', url.searchParams).href).toBe('/homes');
    expect(listingOrigin('rent', new URLSearchParams('from=constructor')).href).toBe('/rentals');
    expect(listingOrigin('rent', searchContext('rent', query, true)).href).toContain('/dashboard/tenant/search?');
  });

  it.each(['//invalid.test', 'https://invalid.test', 'javascript:alert(1)', '/%2f%2finvalid.test', '/\\invalid.test', '/a/..//invalid.test', '/sign-in'])(
    'rejects unsafe sign-in destinations %s', value => expect(safeAuthDestination(value, '/dashboard')).toBe('/dashboard'),
  );

  it('only resumes supported workflows', () => {
    expect(listingIntent('sale', 'rental-application')).toBeUndefined();
    expect(listingIntent('rent', 'purchase-enquiry')).toBeUndefined();
    expect(listingIntent('commercial', 'rental-application')).toBeUndefined();
    expect(listingIntent('rent', 'rental-application')).toBe('rental-application');
    expect(listingIntent('sale', 'purchase-enquiry')).toBe('purchase-enquiry');
    expect(listingIntent('short_let', 'shortlet-booking')).toBe('shortlet-booking');
  });

  it.each(['month', 'year'])('applies %s rental periods to rows and counts without affecting sales', period => {
    const params = new URLSearchParams({ pricePeriod: period, availability: 'now' });
    const filters = readFilters(params, 'rent');
    const api = listingParams('rent', filters, 'newest', 1);
    const query = listingSearch(listingFilterSchema.parse(Object.fromEntries(api)));
    if (!query.ok) throw new Error(query.error);
    expect(query.where.pricePeriod).toEqual({ in: [period, period + 'ly'] });
    expect(query.where.AND).toContainEqual({ OR: [{ availableFrom: null }, { availableFrom: { lte: expect.any(Date) } }] });
    expect(readFilters(params, 'buy').pricePeriod).toBe('');
  });
});
