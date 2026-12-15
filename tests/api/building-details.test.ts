import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(), access: vi.fn(),
  organisation: { findUnique: vi.fn() },
  building: { findFirst: vi.fn(), update: vi.fn() },
  orgMember: { findUnique: vi.fn(), findMany: vi.fn() },
  maintenanceTicket: { findMany: vi.fn() },
  transaction: { findMany: vi.fn() }, rentSchedule: { findMany: vi.fn() },
  agreement: { count: vi.fn() }, user: { findMany: vi.fn() },
  $transaction: vi.fn(), $queryRaw: vi.fn(), buildingActivity: { create: vi.fn() },
}));
vi.mock('@/lib/api-auth', () => ({ withAuth: mocks.auth }));
vi.mock('@/lib/org-property-access', () => ({ getOrgPropertyAccess: mocks.access }));
vi.mock('@/lib/prisma', () => ({ prisma: mocks }));
import { GET, PATCH } from '@/app/api/orgs/[id]/buildings/[buildingId]/route';

const params = { params: Promise.resolve({ id: 'org-a', buildingId: 'building-a' }) };
const request = () => new NextRequest('http://localhost/api/orgs/org-a/buildings/building-a');
beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.mockResolvedValue({ user: { id: 'manager', role: 'estate_manager' } });
  mocks.access.mockResolvedValue({ allowed: true, canManage: true, isOwner: true, org: { ownerId: 'manager' } });
  mocks.organisation.findUnique.mockResolvedValue({ ownerId: 'manager' });
  mocks.orgMember.findUnique.mockResolvedValue(null);
  mocks.orgMember.findMany.mockResolvedValue([]);
  mocks.user.findMany.mockResolvedValue([]);
  mocks.maintenanceTicket.findMany.mockResolvedValue([]);
  mocks.transaction.findMany.mockResolvedValue([]);
  mocks.rentSchedule.findMany.mockResolvedValue([]);
  mocks.agreement.count.mockResolvedValue(0);
  mocks.$transaction.mockImplementation((work) => work(mocks));
  mocks.$queryRaw.mockResolvedValue([]);
  mocks.building.update.mockResolvedValue({ id: 'building-a', name: 'Test building' });
  mocks.building.findFirst.mockResolvedValue({
    id: 'building-a', name: 'Test building', estateListingId: 'shared-estate',
    units: ['ACR110', 'ACR12', 'ACR11'].map((unitNumber, i) => ({ id: `unit-${i}`, unitNumber, occupancy: i === 0 ? 'OCCUPIED' : 'VACANT', status: i === 1 ? 'MAINTENANCE' : 'AVAILABLE', occupancyState: 'vacant', rent: 1200000, pricePeriod: 'year', listings: [], listing: null })),
    documents: [], activity: [], inspections: [],
  });
});

describe('building workspace scope and permissions', () => {
  it('requires estate manager/admin authentication before reading records', async () => {
    mocks.auth.mockResolvedValue(NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 }));
    expect((await GET(request(), params)).status).toBe(403);
    expect(mocks.auth).toHaveBeenCalledWith(expect.anything(), ['estate_manager', 'admin']);
    expect(mocks.building.findFirst).not.toHaveBeenCalled();
  });
  it('denies another organization before fetching building records', async () => {
    mocks.access.mockResolvedValue({ allowed: false, status: 403, error: 'FORBIDDEN' });
    expect((await GET(request(), params)).status).toBe(403);
    expect(mocks.building.findFirst).not.toHaveBeenCalled();
  });
  it('scopes the building and its units to the organization', async () => {
    await GET(request(), params);
    expect(mocks.building.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'building-a', organizationId: 'org-a' }, include: expect.objectContaining({ units: expect.objectContaining({ where: { organizationId: 'org-a' } }) }) }));
  });
  it('returns 404 for a missing building', async () => {
    mocks.building.findFirst.mockResolvedValue(null);
    expect((await GET(request(), params)).status).toBe(404);
    expect(mocks.transaction.findMany).not.toHaveBeenCalled();
  });
  it('withholds financial records and editing authority from read-only members', async () => {
    mocks.organisation.findUnique.mockResolvedValue({ ownerId: 'other' });
    mocks.access.mockResolvedValue({ allowed: true, canManage: false });
    mocks.orgMember.findUnique.mockResolvedValue({ role: 'staff', status: 'active' });
    const { data } = await (await GET(request(), params)).json();
    expect(data.permissions).toEqual({ canManage: false, canViewFinancials: false });
    expect(data.financials).toBeNull();
    expect(mocks.transaction.findMany).not.toHaveBeenCalled();
    expect(mocks.rentSchedule.findMany).not.toHaveBeenCalled();
  });
  it('lets an active accountant view finances without granting property mutation', async () => {
    mocks.organisation.findUnique.mockResolvedValue({ ownerId: 'other' });
    mocks.access.mockResolvedValue({ allowed: true, canManage: false });
    mocks.orgMember.findUnique.mockResolvedValue({ role: 'accountant', status: 'active' });
    const { data } = await (await GET(request(), params)).json();
    expect(data.permissions).toEqual({ canManage: false, canViewFinancials: true });
  });
  it('denies unauthorized building edits before parsing a request body', async () => {
    mocks.access.mockResolvedValue({ allowed: false, status: 403, error: 'FORBIDDEN' });
    expect((await PATCH(request(), params)).status).toBe(403);
    expect(mocks.access).toHaveBeenCalledWith(expect.anything(), 'org-a', 'manage');
    expect(mocks.building.update).not.toHaveBeenCalled();
  });
  it('records cover and gallery changes in the existing photo activity log', async () => {
    const body = { gallery: ['/uploads/estate-manager/org-a/buildings/photo.jpg'], coverImageUrl: '/uploads/estate-manager/org-a/buildings/photo.jpg' };
    const response = await PATCH(new NextRequest(request().url, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), params);
    expect(response.status).toBe(200);
    expect(mocks.building.update).toHaveBeenCalledWith({ where: { id: 'building-a' }, data: body });
    expect(mocks.buildingActivity.create).toHaveBeenCalledWith({ data: expect.objectContaining({ buildingId: 'building-a', actorId: 'manager', action: 'photos.updated' }) });
  });
  it('rejects an oversized gallery before changing building records', async () => {
    const response = await PATCH(new NextRequest(request().url, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ gallery: Array(21).fill('/uploads/estate-manager/org-a/buildings/photo.jpg') }) }), params);
    expect(response.status).toBe(400);
    expect(mocks.$transaction).not.toHaveBeenCalled();
  });
  it('sorts the complete inventory before the client paginates and separates request counts', async () => {
    mocks.maintenanceTicket.findMany.mockResolvedValue([{ id: 'one', status: 'open' }, { id: 'two', status: 'in_progress' }, { id: 'three', status: 'closed' }]);
    const { data } = await (await GET(request(), params)).json();
    expect(data.building.units.map((u: { unitNumber: string }) => u.unitNumber)).toEqual(['ACR11', 'ACR12', 'ACR110']);
    expect(data.metrics.maintenanceUnits).toBe(1);
    expect(data.metrics.openMaintenance).toBe(2);
  });
  it('never attributes a parent estate payment to this building', async () => {
    await GET(request(), params);
    expect(mocks.transaction.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { listing: { unit: { buildingId: 'building-a', organizationId: 'org-a' } }, type: 'rent', status: { in: ['released', 'commission_held', 'in_escrow'] } } }));
    expect(mocks.rentSchedule.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { agreement: { listing: { unit: { buildingId: 'building-a', organizationId: 'org-a' } } } } }));
  });
  it('does not mistake a shared estate listing for a unit marketplace listing', async () => {
    const building = await mocks.building.findFirst();
    building.units[0].listing = { id: 'estate', title: 'Shared estate', status: 'active', unitId: null };
    const { data } = await (await GET(request(), params)).json();
    expect(data.building.units.find((unit: { id: string }) => unit.id === 'unit-0').listing).toBeNull();
  });
  it('keeps received money, scheduled arrears and currencies separate', async () => {
    mocks.transaction.findMany.mockResolvedValue([{ id: 'ngn', amount: BigInt(250000), currency: 'NGN' }, { id: 'usd', amount: BigInt(5000), currency: 'USD' }]);
    mocks.rentSchedule.findMany.mockResolvedValue([{ dueDate: '2020-01-01', amount: 10000, status: 'paid' }, { dueDate: '2020-02-01', amount: 5000, status: 'overdue' }, { dueDate: '2099-01-01', amount: 99999, status: 'upcoming' }]);
    const { data } = await (await GET(request(), params)).json();
    expect(data.financials.totals).toContainEqual({ currency: 'NGN', totalDue: 15000, outstanding: 5000, collectionRate: 66.7, collected: 2500 });
    expect(data.financials.totals).toContainEqual({ currency: 'USD', totalDue: 0, outstanding: 0, collectionRate: null, collected: 50 });
  });
});
