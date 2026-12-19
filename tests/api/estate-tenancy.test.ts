import { NextRequest, NextResponse } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  effectivePlan: vi.fn(),
  unit: { findMany: vi.fn(), findFirst: vi.fn() },
  utilityAllocation: { create: vi.fn() },
  organisation: { findUnique: vi.fn() },
  user: { findMany: vi.fn() },
}));
vi.mock('@/lib/api-auth', () => ({
  withAuth: mocks.auth,
  errorResponse: () => NextResponse.json({ success: false }, { status: 400 }),
}));
vi.mock('@/lib/prisma', () => ({ prisma: mocks }));
vi.mock('@/lib/billing', () => ({ effectivePlan: mocks.effectivePlan }));

import { GET as tenants } from '@/app/api/dashboard/estate-manager/tenants/route';
import { GET as utilities, POST as allocate } from '@/app/api/utilities/route';

const manager = { id: 'owner', role: 'estate_manager' };
const unitId = 'cm2tvexcd0001aovj7a08x9jw';
const url = 'http://localhost/api/utilities';

function allocation(id: string) {
  return new NextRequest(url, {
    method: 'POST',
    body: JSON.stringify({
      unitId: id,
      type: 'water',
      amount: 1300.5,
      billingPeriod: '2026-12',
      dueDate: '2026-12-24',
    }),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.auth.mockResolvedValue({ user: manager });
  mocks.effectivePlan.mockResolvedValue('ESTATE_GROWTH');
});

describe('Estate manager tenancy workspaces', () => {
  it('links residents to a unit in the selected organisation', async () => {
    mocks.organisation.findUnique.mockResolvedValue({ ownerId: manager.id });
    mocks.user.findMany.mockResolvedValue([
      {
        id: 'tenant',
        fullName: 'Ada Ojo',
        currentlyRentingUnits: [{ id: unitId, unitNumber: 'A12', occupancy: 'OCCUPIED' }],
      },
    ]);
    const response = await tenants(
      new NextRequest('http://localhost/api/dashboard/estate-manager/tenants?orgId=org')
    );
    const query = mocks.user.findMany.mock.calls[0][0];
    expect(query.select.currentlyRentingUnits.where).toEqual({ organizationId: 'org' });
    expect((await response.json()).data[0]).toMatchObject({ unitId, status: 'active' });
  });

  it('checks the manager’s plan before disclosing units or creating charges', async () => {
    mocks.effectivePlan.mockResolvedValue('ESTATE_STARTER');
    const read = await utilities(new NextRequest(url + '?view=units'));
    const write = await allocate(allocation(unitId));
    for (const response of [read, write]) {
      expect(response.status).toBe(403);
      expect(await response.json()).toMatchObject({ code: 'FEATURE_GATED' });
    }
    expect(mocks.effectivePlan).toHaveBeenCalledWith(manager.id);
    expect(mocks.unit.findMany).not.toHaveBeenCalled();
    expect(mocks.unit.findFirst).not.toHaveBeenCalled();
    expect(mocks.utilityAllocation.create).not.toHaveBeenCalled();
  });

  it('lists only units belonging to the manager’s organisations', async () => {
    mocks.unit.findMany.mockResolvedValue([{ id: unitId, unitNumber: 'A12' }]);
    const response = await utilities(new NextRequest(url + '?view=units'));
    expect(mocks.unit.findMany.mock.calls[0][0].where).toEqual({
      organization: { ownerId: manager.id },
    });
    expect((await response.json()).units[0].id).toBe(unitId);
  });

  it.each([unitId, 'b4df2827-7910-4861-98bb-71eb747ee771'])(
    'can allocate to an owned unit with ID %s',
    async (id) => {
      mocks.unit.findFirst.mockResolvedValue({ id });
      mocks.utilityAllocation.create.mockResolvedValue({ id: 'allocation', unitId: id });
      const response = await allocate(allocation(id));
      expect(response.status).toBe(201);
      expect(mocks.utilityAllocation.create.mock.calls[0][0].data).toMatchObject({
        unitId: id,
        amount: 1300.5,
        currency: 'NGN',
      });
    }
  );

  it('does not record a charge outside the manager’s portfolio', async () => {
    mocks.unit.findFirst.mockResolvedValue(null);
    const response = await allocate(allocation(unitId));
    expect(mocks.auth).toHaveBeenCalledWith(expect.anything(), ['estate_manager', 'admin']);
    expect(mocks.unit.findFirst.mock.calls[0][0].where).toEqual({
      id: unitId,
      organization: { ownerId: manager.id },
    });
    expect(response.status).toBe(404);
    expect(mocks.utilityAllocation.create).not.toHaveBeenCalled();
  });
});
