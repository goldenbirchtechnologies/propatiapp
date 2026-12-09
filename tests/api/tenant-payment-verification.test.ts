import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
  find: vi.fn(),
  update: vi.fn(),
  verify: vi.fn(),
  reconcile: vi.fn(),
  confirm: vi.fn(),
}));
vi.mock('@/lib/prisma', () => ({
  prisma: { transaction: { findUnique: mocks.find, updateMany: mocks.update } },
}));
vi.mock('@/lib/paystack', () => ({ paystack: { verifyTransaction: mocks.verify } }));
vi.mock('@/lib/invoice-payment', () => ({ reconcilePaidInvoice: mocks.reconcile }));
vi.mock('@/lib/confirm-paystack-payment', () => ({ confirmPaystackPayment: mocks.confirm }));
import { verifyStoredPayment } from '@/lib/verify-payment';
const payment = {
  id: 'p1',
  payerId: 'tenant',
  payeeId: 'owner',
  reference: 'REF',
  status: 'pending',
  amount: BigInt(21000000),
  currency: 'NGN',
  paystackData: { invoiceId: 'invoice1' },
  paidAt: null,
};
const provider = {
  status: true,
  data: {
    reference: 'REF',
    status: 'success',
    amount: 21000000,
    currency: 'NGN',
    paid_at: '2026-12-09T12:00:00Z',
  },
};
const user = { id: 'tenant', role: 'tenant' };
beforeEach(() => {
  vi.resetAllMocks();
  mocks.find.mockResolvedValue(payment);
  mocks.update.mockResolvedValue({ count: 1 });
  mocks.verify.mockResolvedValue(provider);
});
describe('payment verification guards', () => {
  it('does not verify another tenant’s payment', async () => {
    expect(
      (await verifyStoredPayment({ id: 'p1' }, { id: 'stranger', role: 'tenant' })).status,
    ).toBe(403);
    expect(mocks.verify).not.toHaveBeenCalled();
  });
  it.each([{ amount: 210000 }, { currency: 'USD' }, { reference: 'OTHER' }])(
    'rejects provider mismatch %j',
    async (override) => {
      mocks.verify.mockResolvedValue({ ...provider, data: { ...provider.data, ...override } });
      expect((await verifyStoredPayment({ id: 'p1' }, user)).status).toBe(409);
      expect(mocks.update).not.toHaveBeenCalled();
    },
  );
  it('preserves pending while the gateway is still processing', async () => {
    mocks.verify.mockResolvedValue({
      ...provider,
      data: { ...provider.data, status: 'processing' },
    });
    const response = await verifyStoredPayment({ id: 'p1' }, user);
    expect((await response.json()).retryable).toBe(true);
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it('does not turn a provider outage into a failed payment', async () => {
    mocks.verify.mockRejectedValue(new Error('offline'));
    expect((await verifyStoredPayment({ id: 'p1' }, user)).status).toBe(503);
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it('retains the invoice link and date, and reconciles a confirmed charge', async () => {
    mocks.find.mockResolvedValueOnce(payment).mockResolvedValue({
      ...payment,
      status: 'in_escrow',
      paidAt: new Date(provider.data.paid_at),
    });
    expect((await verifyStoredPayment({ id: 'p1' }, user)).status).toBe(200);
    expect(mocks.confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        reference: 'REF',
        amount: 21000000,
        paid_at: provider.data.paid_at,
      }),
    );
    expect(mocks.reconcile).toHaveBeenCalledWith('p1');
  });
  it('does not regress a webhook success when a stale failure arrives', async () => {
    mocks.verify.mockResolvedValue({ ...provider, data: { ...provider.data, status: 'failed' } });
    mocks.find.mockResolvedValueOnce(payment).mockResolvedValue({ ...payment, status: 'released' });
    expect((await verifyStoredPayment({ id: 'p1' }, user)).status).toBe(200);
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'p1', status: 'pending' } }),
    );
  });
  it('never re-confirms a refunded payment', async () => {
    mocks.find.mockResolvedValue({ ...payment, status: 'refunded' });
    expect((await verifyStoredPayment({ id: 'p1' }, user)).status).toBe(409);
    expect(mocks.verify).not.toHaveBeenCalled();
  });
});
