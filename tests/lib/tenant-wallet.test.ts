import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '@prisma/client';
import { availableKobo, canCheckStatus, parseAmount } from '@/lib/tenant-wallet';
import { beginDeposit, checkWalletPayment, reconcileWalletPayments, requestWithdrawal, settleWalletPayment } from '@/lib/wallet-payments';

const mocks = vi.hoisted(() => ({
  wallet: { findUnique: vi.fn(), findUniqueOrThrow: vi.fn(), update: vi.fn(), upsert: vi.fn() },
  walletTransaction: { findUnique: vi.fn(), findUniqueOrThrow: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  preview: vi.fn(),
  paystack: {
    initializePayment: vi.fn(), verifyPayment: vi.fn(), createTransferRecipient: vi.fn(),
    initiateTransfer: vi.fn(), fetchTransfer: vi.fn(), isConfigured: vi.fn(() => true),
  },
}));
vi.mock('@/lib/prisma', () => ({
  prisma: { ...mocks, $transaction: (fn: (tx: unknown) => unknown) => fn({ ...mocks, $queryRaw: vi.fn() }) },
}));
vi.mock('@/lib/settlement', () => ({ previewSettlementAccount: mocks.preview }));
vi.mock('@/lib/paystack', () => ({ paystack: mocks.paystack, PaystackApiError: class extends Error {} }));

const decimal = (n: number) => new Prisma.Decimal(n);
const user = { id: 'tenant', role: 'tenant', email: 'tenant@example.invalid' };
const wallet = {
  id: 'wallet', userId: user.id, balance: decimal(6000), reservedBalance: decimal(1000),
  currency: 'NGN', isLocked: false,
};
const deposit = {
  id: 'entry', userId: user.id, walletId: wallet.id, reference: 'wdep-' + 'a'.repeat(32),
  type: 'deposit', status: 'pending', amount: decimal(1000), currency: 'NGN',
};
const charge = {
  reference: deposit.reference, amount: 100000, currency: 'NGN',
  metadata: { userId: user.id, walletDeposit: true },
};
const transfer = { reference: 'twd-' + 'b'.repeat(32), amount: 100000, currency: 'NGN' };
const withdrawal = { ...deposit, reference: transfer.reference, type: 'withdrawal' };
const request = {
  amount: '1000', bankCode: '044', accountNumber: '0123456789', confirmed: true,
  idempotencyKey: '229847ff-45b7-4113-8503-4b14eea140bb', accountName: 'TOLA BELLO',
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.wallet.findUnique.mockResolvedValue(wallet);
  mocks.wallet.findUniqueOrThrow.mockResolvedValue(wallet);
  mocks.wallet.upsert.mockResolvedValue(wallet);
  mocks.walletTransaction.findUnique.mockResolvedValue(null);
  mocks.walletTransaction.update.mockImplementation(({ data }) => ({ ...deposit, ...data }));
  mocks.walletTransaction.create.mockImplementation(({ data }) => data);
  mocks.preview.mockResolvedValue({ state: 'verified', resolvedName: request.accountName, bankName: 'Sample Bank' });
});

describe('Tenant wallet', () => {
  it('uses kobo, rejects fractional kobo and excludes held funds', () => {
    expect(parseAmount('500.01')).toBe(50001);
    for (const value of ['1e4', 500.001, Infinity, -5, null, [], '']) expect(parseAmount(value)).toBe(0);
    expect(availableKobo(5.1, 2.9)).toBe(220);
    expect(availableKobo(50, 60)).toBe(0);
    expect(canCheckStatus('RENT-001')).toBe(false);
  });

  it('creates a pending entry against the real wallet before exposing checkout', async () => {
    mocks.paystack.initializePayment.mockImplementation(async ({ reference }) => ({
      status: true, data: { reference, authorization_url: 'https://checkout.paystack.com/test' },
    }));
    await expect(beginDeposit(user, '99.99')).rejects.toThrow('₦100');
    const checkout = await beginDeposit(user, '123.45');
    expect(mocks.paystack.initializePayment).toHaveBeenCalledWith(expect.objectContaining({
      amount: 12345, callback_url: expect.stringMatching(/\/dashboard\/tenant\/wallet$/),
    }));
    expect(mocks.walletTransaction.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      walletId: wallet.id, amount: 123.45, status: 'pending', reference: checkout.reference,
    }) });
    expect(mocks.wallet.update).not.toHaveBeenCalled();
  });

  it('refuses unowned, unknown and mismatched payments before changing the balance', async () => {
    await expect(checkWalletPayment(user.id, 'rent-01')).rejects.toThrow();
    await expect(checkWalletPayment(user.id, deposit.reference)).rejects.toThrow();
    mocks.walletTransaction.findUnique.mockResolvedValue(deposit);
    await expect(checkWalletPayment('someone-else', deposit.reference)).rejects.toThrow();
    expect(mocks.paystack.verifyPayment).not.toHaveBeenCalled();
    for (const bad of [{ amount: 1000 }, { currency: 'USD' }, { metadata: { userId: 'other', walletDeposit: true } }]) {
      await expect(settleWalletPayment({ ...charge, ...bad }, 'success')).rejects.toThrow();
    }
    expect(mocks.wallet.update).not.toHaveBeenCalled();
  });

  it('credits once when a webhook and a checkout return report the same payment', async () => {
    mocks.walletTransaction.findUnique.mockResolvedValueOnce(deposit).mockResolvedValue({ ...deposit, status: 'success' });
    await settleWalletPayment(charge, 'success');
    await settleWalletPayment(charge, 'success');
    await checkWalletPayment(user.id, deposit.reference);
    expect(mocks.wallet.update).toHaveBeenCalledTimes(1);
    expect(mocks.wallet.update.mock.calls[0][0].data.balance.toNumber()).toBe(7000);
  });

  it('rechecks abandoned checkout and uncertain transfers without resending them', async () => {
    mocks.walletTransaction.findMany.mockResolvedValue([deposit, withdrawal]);
    mocks.walletTransaction.findUnique.mockImplementation(({ where }) =>
      where.reference === deposit.reference ? deposit : withdrawal
    );
    mocks.paystack.verifyPayment.mockResolvedValue({ status: true, data: { ...charge, status: 'abandoned' } });
    mocks.paystack.fetchTransfer.mockRejectedValue(new Error('Timeout'));
    await expect(reconcileWalletPayments()).resolves.toEqual({ checked: 2, settled: 1, errors: 1 });
    expect(mocks.walletTransaction.update.mock.calls[0][0].data.status).toBe('failed');
    expect(mocks.wallet.update.mock.calls[0][0].data.balance.toNumber()).toBe(6000);
    expect(mocks.walletTransaction.updateMany).toHaveBeenCalledTimes(1);
    expect(mocks.paystack.initiateTransfer).not.toHaveBeenCalled();
  });

  it('blocks insufficient funds, locked wallets and identity mismatches', async () => {
    await expect(requestWithdrawal(user.id, { ...request, amount: 5000.01 })).rejects.toThrow('available');
    mocks.wallet.findUnique.mockResolvedValueOnce({ ...wallet, isLocked: true });
    await expect(requestWithdrawal(user.id, request)).rejects.toThrow('locked');
    mocks.preview.mockResolvedValueOnce({ state: 'mismatch' });
    await expect(requestWithdrawal(user.id, request)).rejects.toThrow('identity');
    await expect(requestWithdrawal(user.id, { ...request, accountName: 'Changed' })).rejects.toThrow('changed');
    expect(mocks.paystack.createTransferRecipient).not.toHaveBeenCalled();
    expect(mocks.wallet.update).not.toHaveBeenCalled();
  });

  it('only reserves after review and keeps the hold on an ambiguous network failure', async () => {
    await requestWithdrawal(user.id, { ...request, confirmed: false });
    expect(mocks.wallet.update).not.toHaveBeenCalled();
    mocks.paystack.createTransferRecipient.mockResolvedValue({
      status: true, data: { recipient_code: 'RCP_bank', details: { bank_code: '044', account_number: '0123456789' } },
    });
    mocks.paystack.initiateTransfer.mockRejectedValue(new Error('Timeout'));
    mocks.walletTransaction.findUniqueOrThrow.mockResolvedValue(withdrawal);
    await expect(requestWithdrawal(user.id, request)).resolves.toMatchObject({ status: 'pending' });
    expect(mocks.wallet.update.mock.calls[0][0].data.reservedBalance.increment).toBe(1000);
    mocks.walletTransaction.findUnique.mockResolvedValue(withdrawal);
    await requestWithdrawal(user.id, request);
    expect(mocks.paystack.initiateTransfer).toHaveBeenCalledTimes(1);
    expect(mocks.wallet.update).toHaveBeenCalledTimes(1);
  });

  it.each(['failed', 'success', 'reversed'] as const)('releases a hold once for %s', async status => {
    mocks.walletTransaction.findUnique.mockResolvedValueOnce(withdrawal).mockResolvedValue({ ...withdrawal, status });
    await settleWalletPayment(transfer, status);
    await settleWalletPayment(transfer, status);
    expect(mocks.wallet.update).toHaveBeenCalledTimes(1);
    const { balance, reservedBalance } = mocks.wallet.update.mock.calls[0][0].data;
    expect(reservedBalance.decrement.toNumber()).toBe(1000);
    expect(balance.toNumber()).toBe(status === 'success' ? 5000 : 6000);
  });

  it('returns a reversed payout without releasing a second reservation', async () => {
    mocks.walletTransaction.findUnique.mockResolvedValue({ ...withdrawal, status: 'success' });
    await settleWalletPayment(transfer, 'reversed');
    const { balance, reservedBalance } = mocks.wallet.update.mock.calls[0][0].data;
    expect(balance.toNumber()).toBe(7000);
    expect(reservedBalance).toBeUndefined();
  });
});
