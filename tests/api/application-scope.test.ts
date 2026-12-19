import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from '@/app/api/applications/route';

const db = vi.hoisted(() => ({
  agentAssignment: { findMany: vi.fn() },
  agentPropertyAssignment: { findMany: vi.fn() },
  listing: { findMany: vi.fn(), findUnique: vi.fn() },
  application: { findMany: vi.fn(), count: vi.fn(), findFirst: vi.fn(), create: vi.fn() },
  notification: { createMany: vi.fn() },
  user: { findUnique: vi.fn() },
}));
const auth = vi.hoisted(() => vi.fn());
vi.mock('@/lib/prisma', () => ({ prisma: db }));
vi.mock('@/lib/api-auth', () => ({ withAuth: auth }));

describe('rental application scope', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    auth.mockResolvedValue({ user: { role: 'agent', id: 'agent' } });
    db.agentAssignment.findMany.mockResolvedValue([
      { listingId: 'permitted', permissions: ['view_applications'] },
      { listingId: 'denied', permissions: [] },
    ]);
    db.agentPropertyAssignment.findMany.mockResolvedValue([
      { propertyId: 'building', permissions: ['view_applications'] },
    ]);
    db.listing.findMany.mockResolvedValue([{ id: 'property-listing' }, { id: 'permitted' }]);
    db.application.findMany.mockResolvedValue([]);
    db.application.count.mockResolvedValue(0);
  });

  it('deduplicates direct and property mandates for both rows and count', async () => {
    expect((await GET(new NextRequest('http://localhost/api/applications'))).status).toBe(200);
    const scope = { listingId: { in: ['permitted', 'property-listing'] } };
    expect(db.application.findMany.mock.calls[0][0].where).toEqual(scope);
    expect(db.application.count.mock.calls[0][0].where).toEqual(scope);
  });

  it('sends the applicant name and deep link only to current managers of this listing', async () => {
    auth.mockResolvedValue({ user: { role: 'tenant', id: 'tenant', fullName: 'Tenant' } });
    db.user.findUnique.mockResolvedValue({ fullName: 'Tenant', email: 'tenant@example.test' });
    const owner = { id: 'owner', role: 'landlord' };
    const seat = (id: string, propertyIds: string[]) => ({
      status: 'active', role: 'manager', scope: 'selected', propertyIds,
      user: { id, role: 'estate_manager' },
    });
    db.listing.findUnique.mockResolvedValue({
      id: 'flat', listingType: 'rent', title: 'Flat', status: 'active', ownerId: owner.id, owner,
      orgListings: [{ org: { owner, members: [
        seat('assigned', ['flat']), seat('other', ['other-flat']),
        { ...seat('revoked', ['flat']), invitationRevokedAt: new Date() },
      ] } }],
    });
    db.application.findFirst.mockResolvedValue(null);
    const id = 'c123456789012345678901234';
    db.application.create.mockResolvedValue({ id, listingId: 'flat', tenantId: 'tenant', listing: { price: 150000 } });
    db.notification.createMany.mockResolvedValue({ count: 2 });
    const response = await POST(new NextRequest('http://localhost/api/applications', {
      method: 'POST', body: JSON.stringify({ listingId: 'flat' }),
    }));
    expect(response.status).toBe(201);
    expect((await response.json()).data.applicationUrl).toBe('/dashboard/tenant/applications/' + id);
    expect(db.notification.createMany.mock.calls[0][0].data).toMatchObject([
      { userId: 'owner', data: { actionUrl: '/dashboard/landlord/applications/' + id } },
      { userId: 'assigned', data: { actionUrl: '/dashboard/estate-manager/applications/' + id } },
    ]);
  });

  it.each(['denied', 'unrelated'])('rejects a listing filter outside the agent assignment (%s)', async id => {
    const response = await GET(new NextRequest('http://localhost/api/applications?listingId=' + id));
    expect(response.status).toBe(403);
    expect(db.application.findMany).not.toHaveBeenCalled();
    expect(db.application.count).not.toHaveBeenCalled();
  });

  it.each(['permitted', 'property-listing'])('allows a permitted listing filter (%s)', async id => {
    const response = await GET(new NextRequest('http://localhost/api/applications?listingId=' + id));
    expect(response.status).toBe(200);
    expect(db.application.findMany.mock.calls[0][0].where).toEqual({ listingId: id });
    expect(db.application.count.mock.calls[0][0].where).toEqual({ listingId: id });
  });
});
