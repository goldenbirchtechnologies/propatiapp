import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { notifyRentalApplication } from '@/lib/email/rental-application';
vi.mock('@/lib/email/rental-application', () => ({ notifyRentalApplication: vi.fn() }));
const mocks = vi.hoisted(() => ({ auth: vi.fn(), manages: vi.fn(), $transaction: vi.fn(), $queryRaw: vi.fn(), application: { findUnique: vi.fn(), update: vi.fn() }, listing: { findUnique: vi.fn() }, organisation: { count: vi.fn() }, unit: { findUnique: vi.fn() }, agreement: { findFirst: vi.fn(), create: vi.fn() } }));
vi.mock('@/lib/api-auth', () => ({ withAuth: mocks.auth }));
vi.mock('@/lib/org-scope', () => ({ userManagesListing: mocks.manages }));
vi.mock('@/lib/agent-access', () => ({ getActiveAgentAssignment: vi.fn(), hasAgentAccessToListing: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: mocks }));
import { PATCH } from '@/app/api/applications/[id]/route';
const approve = () => PATCH(new NextRequest('http://localhost', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'approve' }) }), { params: Promise.resolve({ id: 'application' }) });
beforeEach(() => {
  vi.clearAllMocks(); mocks.auth.mockResolvedValue({ user: { id: 'manager', role: 'estate_manager' } }); mocks.manages.mockResolvedValue(true);
  mocks.application.findUnique.mockResolvedValue({ id: 'application', landlordId: 'owner', tenantId: 'tenant', status: 'pending', listingId: 'listing' });
  mocks.listing.findUnique.mockResolvedValue({ id: 'listing', unitId: 'unit', units: [], orgListings: [{ orgId: 'org' }], price: 120000, pricePeriod: 'year', listingType: 'rent' });
  mocks.organisation.count.mockResolvedValue(1); mocks.$transaction.mockImplementation((callback) => callback(mocks));
  mocks.unit.findUnique.mockResolvedValue({ status: 'AVAILABLE', occupancy: 'VACANT', occupancyState: 'vacant', currentTenantId: null });
  mocks.agreement.findFirst.mockResolvedValue(null); mocks.agreement.create.mockResolvedValue({ id: 'agreement' });
  mocks.application.update.mockResolvedValue({ id: 'application', status: 'accepted' });
});
describe('tenancy creation through application approval', () => {
  it('dispatches acceptance only after commit', async () => {
    mocks.$transaction.mockImplementation(async (callback) => {
      const result = await callback(mocks);
      expect(notifyRentalApplication).not.toHaveBeenCalled();
      return result;
    });
    expect((await approve()).status).toBe(200);
    expect(notifyRentalApplication).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({status: 'accepted'}), 'pending');
  });

  it('does not dispatch acceptance if the transaction rolls back', async () => {
    mocks.$transaction.mockImplementation(async (callback) => {
      await callback(mocks);
      throw Object.assign(new Error('conflict'), {code: 'P2025'});
    });
    expect((await approve()).status).toBe(409);
    expect(notifyRentalApplication).not.toHaveBeenCalled();
  });
  it('blocks read-only organisation members', async () => { mocks.organisation.count.mockResolvedValue(0); expect((await approve()).status).toBe(403); expect(mocks.agreement.create).not.toHaveBeenCalled(); });
  it('does not create a second agreement on repeat approval', async () => { mocks.application.findUnique.mockResolvedValue({ id: 'application', landlordId: 'owner', tenantId: 'tenant', status: 'accepted', listingId: 'listing' }); expect((await approve()).status).toBe(409); expect(mocks.agreement.create).not.toHaveBeenCalled(); });
  it('blocks a new tenancy for occupied or reserved inventory', async () => { mocks.unit.findUnique.mockResolvedValue({ status: 'AVAILABLE', occupancy: 'VACANT', occupancyState: 'reserved', currentTenantId: null }); expect((await approve()).status).toBe(409); expect(mocks.agreement.create).not.toHaveBeenCalled(); });
  it('blocks competing drafts across the unit’s listings', async () => { mocks.agreement.findFirst.mockResolvedValue({ id: 'pending-agreement' }); expect((await approve()).status).toBe(409); expect(mocks.agreement.create).not.toHaveBeenCalled(); expect(mocks.$queryRaw).toHaveBeenCalledTimes(2); });
  it('preserves sale approval for occupied properties and checks only competing sales', async () => {
    mocks.listing.findUnique.mockResolvedValue({ id: 'listing', unitId: 'unit', units: [], orgListings: [{ orgId: 'org' }], price: 50000000, listingType: 'sale' });
    mocks.unit.findUnique.mockResolvedValue({ status: 'RENTED', occupancy: 'OCCUPIED', occupancyState: 'occupied', currentTenantId: 'tenant' });
    expect((await approve()).status).toBe(200);
    expect(mocks.unit.findUnique).not.toHaveBeenCalled();
    expect(mocks.agreement.findFirst.mock.calls[0][0].where.type).toBe('sale');
    expect(mocks.agreement.create.mock.calls[0][0].data.type).toBe('sale');
  });
  it('creates the draft and updates the application in one transaction using the advertised rent period', async () => { expect((await approve()).status).toBe(200); expect(mocks.$transaction).toHaveBeenCalledOnce(); expect(mocks.agreement.create.mock.calls[0][0].data).toMatchObject({ rentPeriod: 'annually', rentAmount: 120000, tenantId: 'tenant', status: 'draft' }); expect(mocks.application.update.mock.calls[0][0].data.status).toBe('accepted'); });
});
