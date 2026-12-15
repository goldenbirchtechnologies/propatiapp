import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(), access: vi.fn(), requirePlan: vi.fn(),
  building: { findMany: vi.fn() }, unit: { findMany: vi.fn(), count: vi.fn() },
  propertyImport: { create: vi.fn() }, $transaction: vi.fn(),
}));
vi.mock('@/lib/entitlements', () => ({ requirePlan: mocks.requirePlan }));
vi.mock('@/lib/api-auth', () => ({ withAuth: mocks.auth }));
vi.mock('@/lib/org-property-access', () => ({ getOrgPropertyAccess: mocks.access }));
vi.mock('@/lib/prisma', () => ({ prisma: mocks }));
import { POST } from '@/app/api/orgs/[id]/property-import/route';

const call = (body: unknown) => POST(new NextRequest('http://localhost/api/orgs/org/property-import', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }), { params: Promise.resolve({ id: 'org' }) });
const unit = { buildingReference: 'BLD-1', unitNumber: '101', type: 'apartment', rent: '100000' };
beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePlan.mockResolvedValue(null);
  mocks.auth.mockResolvedValue({ user: { id: 'user', role: 'estate_manager' } }); mocks.access.mockResolvedValue({ allowed: true, org: { id: 'org', ownerId: 'owner', maxUnits: 100 } });
  mocks.building.findMany.mockResolvedValue([{ id: 'b1', name: 'Building', reference: 'BLD-1', city: 'Lagos', streetAddress: 'Street', estateListingId: null }]); mocks.unit.findMany.mockResolvedValue([]); mocks.unit.count.mockResolvedValue(0); mocks.propertyImport.create.mockResolvedValue({ id: 'review-1' });
});
describe('property import review', () => {
  it('checks the owner plan before parsing a member upload', async () => {
    mocks.requirePlan.mockResolvedValueOnce(Response.json({ code: 'FEATURE_GATED' }, { status: 403 }));
    const response = await call({ kind: 'units', rows: [unit] });
    expect(mocks.requirePlan).toHaveBeenCalledWith('owner', 'ESTATE_STARTER');
    expect(response.status).toBe(403);
    expect(mocks.propertyImport.create).not.toHaveBeenCalled();
  });
  it('rejects a user without organisation management access', async () => {
    mocks.access.mockResolvedValue({ allowed: false, status: 403, error: 'FORBIDDEN' });
    const response = await call({ kind: 'units', rows: [unit] }); expect(response.status).toBe(403); expect(mocks.building.findMany).not.toHaveBeenCalled();
  });
  it('reports duplicate unit numbers case insensitively before saving', async () => {
    const response = await call({ kind: 'units', rows: [unit, { ...unit, unitNumber: '101' }] }); const data = await response.json();
    expect(data.valid).toBe(false); expect(data.errors[1].messages.join(' ')).toMatch(/already exists/); expect(mocks.propertyImport.create).not.toHaveBeenCalled();
  });
  it('requires a valid building in this organisation', async () => {
    const response = await call({ kind: 'units', rows: [{ ...unit, buildingReference: 'OTHER' }] }); const data = await response.json();
    expect(data.valid).toBe(false); expect(data.errors[0].messages.join(' ')).toMatch(/not found/);
  });
  it('rejects a changed file after review', async () => {
    const tx = { $queryRaw: vi.fn(), propertyImport: { findFirst: vi.fn().mockResolvedValue({ id: 'review-1', errors: { fingerprint: 'different' } }), updateMany: vi.fn() } };
    mocks.$transaction.mockImplementation(async (fn) => fn(tx));
    const response = await call({ kind: 'units', rows: [unit], commit: true, reviewId: 'review-1' });
    expect(response.status).toBe(409); expect(tx.propertyImport.updateMany).not.toHaveBeenCalled();
  });
  it('requires review before commit and records successful validation', async () => {
    const denied = await call({ kind: 'units', rows: [unit], commit: true }); expect(denied.status).toBe(400); expect(mocks.$transaction).not.toHaveBeenCalled();
    const reviewed = await call({ kind: 'units', rows: [unit] }); expect((await reviewed.json()).reviewId).toBe('review-1');
  });
});
