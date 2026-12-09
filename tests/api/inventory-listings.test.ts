import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(), access: vi.fn(), gate: vi.fn(), raw: vi.fn(), transaction: vi.fn(),
  listing: { count: vi.fn(), create: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
  unit: { findFirst: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
  userSubscription: { findFirst: vi.fn() },
}));
vi.mock('@/lib/api-auth', () => ({ withAuth: mocks.auth }));
vi.mock('@/lib/org-property-access', () => ({ getOrgPropertyAccess: mocks.access }));
vi.mock('@/lib/entitlements', () => ({ enforceFeatureAccess: mocks.gate }));
vi.mock('@/lib/prisma', () => ({ prisma: { listing: mocks.listing, $transaction: mocks.transaction } }));
import { POST, PATCH } from '@/app/api/orgs/[id]/inventory-listings/route';
const call = (method: 'POST' | 'PATCH', body: unknown) => (method === 'POST' ? POST : PATCH)(new NextRequest('http://localhost/api/orgs/org/inventory-listings', { method, body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }), { params: Promise.resolve({ id: 'org' }) });
const building = { isArchived: false, operationalStatus: 'operational', streetAddress: '12 Example Road', city: 'Lagos', state: 'Lagos', landmark: null };
const unit = { id: 'unit', building, occupancy: 'VACANT', status: 'AVAILABLE', occupancyState: 'vacant', images: [], listings: [], isListed: false, type: 'apartment', bedrooms: 1, bathrooms: 1, sizeSqm: null };
const draft = { unitId: 'unit', title: 'A spacious apartment', description: 'A complete and descriptive listing for a property.', listingType: 'rent', price: 100000, pricePeriod: 'year' };
beforeEach(() => { vi.clearAllMocks(); mocks.auth.mockResolvedValue({ user: { id: 'user', role: 'estate_manager' } }); mocks.access.mockResolvedValue({ allowed: true }); mocks.gate.mockResolvedValue(null); mocks.listing.count.mockResolvedValue(0); mocks.unit.findFirst.mockResolvedValue(unit); mocks.listing.create.mockResolvedValue({ id: 'listing' }); mocks.transaction.mockImplementation(async (fn) => fn({ $queryRaw: mocks.raw, listing: mocks.listing, unit: mocks.unit, userSubscription: mocks.userSubscription })); });
describe('inventory listing eligibility', () => {
  it('rejects occupied inventory before creating a draft', async () => { mocks.unit.findFirst.mockResolvedValue({ ...unit, occupancy: 'OCCUPIED' }); const r = await call('POST', draft); expect(r.status).toBe(400); expect(mocks.listing.create).not.toHaveBeenCalled(); });
  it('rejects inventory already linked to a listing', async () => { mocks.unit.findFirst.mockResolvedValue({ ...unit, listings: [{ id: 'existing' }] }); const r = await call('POST', draft); expect(r.status).toBe(400); expect(mocks.listing.create).not.toHaveBeenCalled(); });
  it('creates a draft linked to the eligible unit and organisation', async () => { const r = await call('POST', draft); expect(r.status).toBe(201); expect(mocks.listing.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ unitId: 'unit', status: 'draft', orgListings: { create: { orgId: 'org' } } }) })); });
  it('lets the owner unpublish a legacy listing without changing unit records', async () => { mocks.listing.findFirst.mockResolvedValue({ id: 'listing', unit: null, ownerId: 'user', status: 'active' }); const r = await call('PATCH', { listingId: 'listing', action: 'unpublish' }); expect(r.status).toBe(200); expect(mocks.listing.update).toHaveBeenCalledWith({ where: { id: 'listing' }, data: { status: 'suspended' } }); expect(mocks.unit.update).not.toHaveBeenCalled(); });
  it('does not publish a legacy listing without unit inventory', async () => { mocks.listing.findFirst.mockResolvedValue({ id: 'listing', unit: null, ownerId: 'user', status: 'draft' }); const r = await call('PATCH', { listingId: 'listing', action: 'publish' }); expect(r.status).toBe(400); expect(mocks.listing.update).not.toHaveBeenCalled(); });
  it('checks availability again when publishing', async () => { mocks.listing.findFirst.mockResolvedValue({ id: 'listing', unit, ownerId: 'user', status: 'draft' }); mocks.unit.findUnique.mockResolvedValue({ ...unit, status: 'MAINTENANCE' }); const r = await call('PATCH', { listingId: 'listing', action: 'publish' }); expect(r.status).toBe(400); expect(mocks.listing.update).not.toHaveBeenCalled(); });
});
