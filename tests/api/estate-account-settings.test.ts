import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET as subscription } from '@/app/api/dashboard/estate-manager/subscription/route';
import { GET as verification } from '@/app/api/dashboard/estate-manager/verifications/route';
import { GET as organization, PATCH as updateOrganization } from '@/app/api/orgs/[id]/route';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  organisation: { findFirst: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
  orgMember: { findFirst: vi.fn(), findUnique: vi.fn(), count: vi.fn() },
  billingAccount: { findUnique: vi.fn() },
  unit: { count: vi.fn() },
  billingInvoice: { findMany: vi.fn() },
  verification: { findMany: vi.fn() },
  businessVerification: { findMany: vi.fn() },
}));
vi.mock('@/lib/api-auth', () => ({ withAuth: mocks.auth }));
vi.mock('@/lib/prisma', () => ({ prisma: mocks }));
const req = (path: string) => new NextRequest(`http://localhost${path}`);
const context = { params: Promise.resolve({ id: 'org-selected' }) };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.auth.mockResolvedValue({ user: { id: 'user-1', role: 'estate_manager' } });
  mocks.organisation.findFirst.mockResolvedValue({ id: 'org-first' });
  mocks.organisation.findUnique.mockResolvedValue({
    id: 'org-selected',
    name: 'Selected estate',
    ownerId: 'user-1',
    planTier: 'starter',
    maxUnits: 10,
    maxSeats: 5,
    billingEmail: null,
  });
  mocks.orgMember.findFirst.mockResolvedValue({ orgId: 'org-selected' });
  mocks.orgMember.findUnique.mockResolvedValue({ role: 'manager', status: 'active' });
  mocks.orgMember.count.mockResolvedValue(2);
  mocks.unit.count.mockResolvedValue(3);
  mocks.billingAccount.findUnique.mockResolvedValue(null);
  mocks.billingInvoice.findMany.mockResolvedValue([]);
  mocks.verification.findMany.mockResolvedValue([]);
  mocks.businessVerification.findMany.mockResolvedValue([]);
});

describe('selected organization access', () => {
  it('scopes subscription data to the requested organization after checking access', async () => {
    const response = await subscription(
      req('/api/dashboard/estate-manager/subscription?orgId=org-selected')
    );
    expect(response.status).toBe(200);
    expect(mocks.billingAccount.findUnique).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
    });
    expect(mocks.orgMember.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          orgId: 'org-selected', userId: 'user-1', status: 'active',
          invitationRevokedAt: null, invitationStatus: { notIn: ['revoked', 'expired'] },
        },
      })
    );
  });

  it('rejects access to a subscription for an unrelated organization', async () => {
    mocks.organisation.findFirst
      .mockResolvedValueOnce({ id: 'org-first' })
      .mockResolvedValueOnce(null);
    mocks.orgMember.findFirst.mockResolvedValue(null);
    expect(
      (await subscription(req('/api/dashboard/estate-manager/subscription?orgId=other'))).status
    ).toBe(403);
    expect(mocks.billingAccount.findUnique).not.toHaveBeenCalled();
  });

  it('rejects unrelated organization verification access before fetching records', async () => {
    mocks.organisation.findFirst
      .mockResolvedValueOnce({ id: 'org-first' })
      .mockResolvedValueOnce(null);
    expect(
      (await verification(req('/api/dashboard/estate-manager/verifications?orgId=other'))).status
    ).toBe(403);
    expect(mocks.verification.findMany).not.toHaveBeenCalled();
    expect(mocks.businessVerification.findMany).not.toHaveBeenCalled();
  });

  it('exposes rejection explanations but withholds internal notes on other business records', async () => {
    mocks.businessVerification.findMany.mockResolvedValue([
      { id: 'approved', status: 'approved', adminNotes: 'Internal review note' },
      { id: 'rejected', status: 'rejected', adminNotes: 'Upload a readable certificate.' },
    ]);
    const result = await (
      await verification(req('/api/dashboard/estate-manager/verifications?orgId=org-selected'))
    ).json();
    expect(mocks.businessVerification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { entityType: 'organisation', entityId: 'org-selected' } })
    );
    expect(result.business[0]).toEqual({
      id: 'approved',
      status: 'approved',
      rejectionReason: null,
    });
    expect(result.business[1].rejectionReason).toBe('Upload a readable certificate.');
  });

  it('allows the organization owner to view settings without a member row', async () => {
    mocks.orgMember.findUnique.mockResolvedValue(null);
    const response = await organization(req('/api/orgs/org-selected?view=settings'), context);
    expect(response.status).toBe(200);
    expect((await response.json()).data.userRole).toBe('owner');
  });

  it('blocks inactive non-owner members from changing organization details', async () => {
    mocks.organisation.findUnique.mockResolvedValue({ ownerId: 'someone-else' });
    mocks.orgMember.findUnique.mockResolvedValue({ role: 'manager', status: 'inactive' });
    const request = new NextRequest('http://localhost/api/orgs/org-selected', {
      method: 'PATCH',
      body: JSON.stringify({ name: 'Unauthorized edit' }),
    });
    expect((await updateOrganization(request, context)).status).toBe(403);
    expect(mocks.organisation.update).not.toHaveBeenCalled();
  });
});

describe('subscription receipts', () => {
  it('does not fabricate a paid receipt from an active subscription', async () => {
    const date = new Date('2026-12-01T00:00:00Z');
    mocks.billingAccount.findUnique.mockResolvedValue({
      plan: 'ESTATE_STARTER',cadence:'monthly',start:date,end:new Date('2099-01-01'),
      status: 'active',
      amount: BigInt(2500000),
      currentPeriodStart: date,
      currentPeriodEnd: date,
      nextBillingDate: date,
      createdAt: date,
    });
    const result = await (
      await subscription(req('/api/dashboard/estate-manager/subscription?orgId=org-selected'))
    ).json();
    expect(result.billingHistory).toEqual([]);
    expect(result.subscription.amount).toBe(25000);
  });

  it('uses settled transaction references, amounts, and currencies for receipts', async () => {
    mocks.billingInvoice.findMany.mockResolvedValue([
      {
        vat:0,
        reference: 'PAY-1',
        amount: 2500000,
        currency: 'NGN',
        status: 'released',
        createdAt: new Date('2026-12-01'),
        description: 'Subscription payment',
      },
    ]);
    const result = await (
      await subscription(req('/api/dashboard/estate-manager/subscription?orgId=org-selected'))
    ).json();
    expect(result.billingHistory).toHaveLength(1);
    expect(result.billingHistory[0]).toMatchObject({
      id: 'PAY-1',
      reference: 'PAY-1',
      amount: 25000,
      currency: 'NGN',
      status: 'paid',
    });
    expect(mocks.billingInvoice.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId:'user-1',status:'paid' },
      })
    );
  });
});
