import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/payments/initiate/route';

const mocks = vi.hoisted(() => ({
  listing: vi.fn(), agreement: vi.fn(), link: vi.fn(), initialize: vi.fn(),
  create: vi.fn(), notify: vi.fn(), rollback: vi.fn(),
}));
vi.mock('@/lib/api-auth', () => ({
  withAuth: async () => ({ user: { id: 'tenant', role: 'tenant', email: 'ada@example.com' } }),
}));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    listing: { findUnique: mocks.listing },
    agreement: { findUnique: mocks.agreement },
    transaction: { findFirst: async () => null },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => {
      try {
        return await fn({ transaction: { create: mocks.create }, agreement: { update: mocks.link } });
      } catch (error) {
        mocks.rollback();
        throw error;
      }
    },
  },
}));
vi.mock('@/lib/paystack', () => ({ paystack: { initializePayment: mocks.initialize }, PaystackApiError: class extends Error {} }));
vi.mock('@/lib/stamp-duty-assessment', () => ({ loadStampDutyContext: vi.fn() }));
vi.mock('@/lib/notification-service', () => ({ notificationService: { notifyUsersForEvent: mocks.notify } }));

const agreement = {
  id: 'cm2tvexcd0001aovj7a08x9jw', listingId: 'cm2tvexcd0002aovj7a08x9jw',
  tenantId: 'tenant', landlordId: 'owner', rentAmount: 200000, status: 'fully_signed',
};

function initiate() {
  return POST(new NextRequest('http://localhost/api/payments/initiate', {
    method: 'POST',
    body: JSON.stringify({
      listingId: agreement.listingId, agreementId: agreement.id, type: 'rent',
      amount: agreement.rentAmount, metadata: { includeStampDuty: 'false' },
    }),
  }));
}

describe('payment agreement binding', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.listing.mockResolvedValue({
      id: agreement.listingId, ownerId: 'owner', listingType: 'rent', status: 'active', price: 200000,
    });
    mocks.agreement.mockResolvedValue(agreement);
    mocks.initialize.mockResolvedValue({ data: { authorization_url: 'https://example.com/checkout' } });
    mocks.create.mockResolvedValue({ id: 'txn', payeeId: 'owner' });
    mocks.notify.mockResolvedValue(undefined);
  });

  it.each([
    [{ tenantId: 'other' }, 403], [{ listingId: 'other' }, 400],
    [{ landlordId: 'other' }, 400], [{ status: 'expired' }, 400],
  ] as const)('rejects mismatched agreements before contacting Paystack (%j)', async (change, status) => {
    mocks.agreement.mockResolvedValue({ ...agreement, ...change });
    expect((await initiate()).status).toBe(status);
    expect(mocks.initialize).not.toHaveBeenCalled();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('does not create a pending transaction if initialization fails', async () => {
    mocks.initialize.mockResolvedValue({ data: {} });
    expect((await initiate()).status).toBe(502);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('rolls back if the agreement has changed by the time the payment is linked', async () => {
    mocks.link.mockRejectedValue(Object.assign(new Error('Agreement changed'), { code: 'P2025' }));
    expect((await initiate()).status).toBe(409);
    expect(mocks.link.mock.calls[0][0].where).toMatchObject({
      id: agreement.id, listingId: agreement.listingId, tenantId: 'tenant', landlordId: 'owner',
      status: { in: expect.arrayContaining(['fully_signed']) },
    });
    expect(mocks.rollback).toHaveBeenCalledOnce();
    expect(mocks.notify).not.toHaveBeenCalled();
  });
});
