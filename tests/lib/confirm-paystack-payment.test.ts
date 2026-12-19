import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
  find: vi.fn(),
  update: vi.fn(),
  wallet: vi.fn(),
  provision: vi.fn(),
  credit: vi.fn(),
  entry: vi.fn(),
  notify: vi.fn(),
  lock: vi.fn(),
  reconcile: vi.fn(),
  sync: vi.fn(),
}));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    $transaction: (fn: (tx: unknown) => unknown) =>
      fn({
        $queryRaw: mocks.lock,
        transaction: { findUnique: mocks.find, update: mocks.update },
        wallet: { createMany: mocks.provision, findUnique: mocks.wallet, update: mocks.credit },
        walletTransaction: { create: mocks.entry },
        notification: { createMany: mocks.notify },
      }),
  },
}));
vi.mock('@/lib/wallet-service', () => ({ getSystemWalletUserId: () => null }));
vi.mock('@/lib/invoice-payment', () => ({ reconcilePaidInvoice: mocks.reconcile }));
vi.mock('@/lib/shortlet-bookings', () => ({ syncShortletBookingPayment: mocks.sync }));
import { confirmPaystackPayment } from '@/lib/confirm-paystack-payment';
const record = {
  id: 'p1',
  reference: 'REF',
  payerId: 'tenant',
  payeeId: 'owner',
  agentId: null,
  type: 'rent',
  status: 'pending',
  amount: BigInt(21000000),
  currency: 'NGN',
  platformFee: BigInt(2100000),
  agentCommission: BigInt(0),
  payeeAmount: BigInt(18900000),
  paystackData: { invoiceId: 'inv' },
};
const charge = {
  reference: 'REF',
  amount: 21000000,
  currency: 'NGN',
  paid_at: '2026-12-09T12:00:00Z',
  metadata: { collectionType: 'direct' },
};
beforeEach(() => {
  vi.resetAllMocks();
  mocks.find.mockResolvedValue(record);
  mocks.wallet.mockResolvedValue({ id: 'wallet', userId: 'owner', currency: 'NGN', balance: 1000 });
});
describe('atomic payment confirmation', () => {
  it('records the confirmed amount in naira once in the recipient wallet', async () => {
    await confirmPaystackPayment(charge);
    expect(mocks.lock).toHaveBeenCalledTimes(2);
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          paidAt: new Date(charge.paid_at),
          paystackData: expect.objectContaining({ invoiceId: 'inv' }),
        }),
      }),
    );
    expect(mocks.entry).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          amount: 189000,
          openingBalance: 1000,
          closingBalance: 190000,
        }),
      }),
    );
    expect(mocks.reconcile).toHaveBeenCalledWith('p1', expect.anything());
  });
  it('does not credit a wallet again for a repeated webhook', async () => {
    mocks.find.mockResolvedValue({ ...record, status: 'in_escrow' });
    await confirmPaystackPayment(charge);
    expect(mocks.credit).not.toHaveBeenCalled();
    expect(mocks.provision).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it('provisions a missing wallet before crediting and aborts if the recipient cannot be credited', async () => {
    mocks.wallet.mockResolvedValueOnce(null);
    await expect(confirmPaystackPayment(charge)).rejects.toThrow('recipient wallet');
    expect(mocks.provision).toHaveBeenCalledWith({
      data: [{ userId: 'owner', currency: 'NGN' }], skipDuplicates: true,
    });
    expect(mocks.notify).not.toHaveBeenCalled();
    expect(mocks.entry).not.toHaveBeenCalled();
    await confirmPaystackPayment(charge);
    expect(mocks.credit).toHaveBeenCalledTimes(1);
  });
  it('keeps the agent informed when a sale commission is held', async () => {
    mocks.find.mockResolvedValue({
      ...record,
      type: 'sale',
      agentId: 'agent',
      agentCommission: BigInt(100000),
    });
    const result = await confirmPaystackPayment(charge);
    expect(result.status).toBe('commission_held');
    expect(mocks.notify).toHaveBeenCalledWith({
      data: expect.arrayContaining([expect.objectContaining({ userId: 'agent' })]),
    });
  });
  it('rejects an amount mismatch before changing the payment', async () => {
    await expect(confirmPaystackPayment({ ...charge, amount: 210000 })).rejects.toThrow('mismatch');
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it('does not restore a refunded payment', async () => {
    mocks.find.mockResolvedValue({ ...record, status: 'refunded' });
    await confirmPaystackPayment(charge);
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.credit).not.toHaveBeenCalled();
  });
});
