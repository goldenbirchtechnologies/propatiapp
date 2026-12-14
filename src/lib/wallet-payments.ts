import { createHash, randomUUID } from 'node:crypto';
import type { WalletTransaction, WalletTransactionStatus } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { paystack, PaystackApiError } from '@/lib/paystack';
import { previewSettlementAccount } from '@/lib/settlement';
import { getAppUrl } from '@/lib/urls';
import {
  availableKobo, canCheckStatus, MIN_DEPOSIT, MIN_WITHDRAWAL, parseAmount, type WalletResult,
} from '@/lib/tenant-wallet';

export class WalletError extends Error {
  constructor(message: string, readonly status = 400, readonly code = 'WALLET_ERROR') {
    super(message);
  }
}

function requireProvider() {
  if (!paystack.isConfigured()) {
    throw new WalletError('Payments are temporarily unavailable. Please try again later.', 503);
  }
}

function requireOpenWallet(wallet: { isLocked: boolean; currency: string }) {
  if (wallet.isLocked) throw new WalletError('Your wallet is locked. Contact support for help.', 409);
  if (wallet.currency !== 'NGN') throw new WalletError('Only NGN wallets are supported.', 422);
}

function result(row: WalletTransaction): WalletResult {
  return { reference: row.reference!, status: row.status, amount: Number(row.amount) };
}

export async function beginDeposit(user: { id: string; email: string; role: string }, amount: unknown) {
  const kobo = parseAmount(amount);
  if (kobo < MIN_DEPOSIT * 100) throw new WalletError('Enter at least ₦100, with up to two decimal places.');
  requireProvider();
  const wallet = await prisma.wallet.upsert({
    where: { userId: user.id },
    create: { userId: user.id, currency: 'NGN' },
    update: {},
  });
  requireOpenWallet(wallet);
  const reference = 'wdep-' + randomUUID().replaceAll('-', '');
  const path = user.role === 'tenant' ? '/dashboard/tenant/wallet' : '/dashboard/wallet';
  const base = getAppUrl();
  const callback = new URL(path, base.includes('://') ? base : 'https://' + base);
  const cancel = new URL(callback);
  cancel.searchParams.set('reference', reference);
  const checkout = await paystack.initializePayment({
    email: user.email,
    amount: kobo,
    reference,
    metadata: { walletDeposit: true, userId: user.id, cancel_action: cancel.href },
    callback_url: callback.href,
  });
  const url = checkout.data?.authorization_url;
  if (!checkout.status || checkout.data?.reference !== reference || !url ||
      new URL(url).origin !== 'https://checkout.paystack.com') {
    throw new WalletError('Unable to start Paystack checkout. Please try again.', 502);
  }
  // A checkout is only handed to the payer after its intended credit is recorded.
  await prisma.walletTransaction.create({
    data: {
      walletId: wallet.id, userId: user.id, reference, type: 'deposit', status: 'pending',
      amount: kobo / 100, currency: 'NGN', openingBalance: wallet.balance,
      closingBalance: wallet.balance, description: 'Wallet deposit',
    },
  });
  return { reference, authorizationUrl: url };
}

const withdrawalSchema = z.object({
  accountNumber: z.string().regex(/^\d{10}$/),
  bankCode: z.string().regex(/^\d{3,6}$/),
  amount: z.union([z.number(), z.string()]),
  confirmed: z.boolean(),
  idempotencyKey: z.string().uuid(),
  accountName: z.string().optional(),
});

export async function requestWithdrawal(userId: string, body: unknown) {
  const input = withdrawalSchema.safeParse(body);
  if (!input.success) throw new WalletError('Choose a bank and enter a 10-digit account number.');
  const { accountNumber, bankCode, amount, confirmed, idempotencyKey, accountName } = input.data;
  const kobo = parseAmount(amount);
  if (kobo < MIN_WITHDRAWAL * 100) throw new WalletError('Enter at least ₦500, with up to two decimal places.');
  requireProvider();
  const reference = 'twd-' + createHash('sha256').update(userId + ':' + idempotencyKey).digest('hex').slice(0, 32);
  const existing = await prisma.walletTransaction.findUnique({ where: { reference } });
  if (existing) return result(existing);

  const wallet = await prisma.wallet.findUnique({ where: { userId } });
  if (!wallet) throw new WalletError('Deposit money before making a withdrawal.', 409);
  requireOpenWallet(wallet);
  if (kobo > availableKobo(Number(wallet.balance), Number(wallet.reservedBalance))) {
    throw new WalletError('This amount exceeds your available balance.', 409);
  }
  // Re-resolve on confirmation. Never accept a recipient code or identity from the browser.
  const preview = await previewSettlementAccount(userId, { bankCode, accountNumber }, { requireNameMatch: true, requireBothNames: true });
  if (preview.state === 'no_identity') {
    throw new WalletError('Verify your identity before withdrawing money.', 409, 'VERIFY_IDENTITY');
  }
  if (preview.state !== 'verified' || !preview.resolvedName || !preview.bankName) {
    throw new WalletError('We couldn’t verify this account against your identity. Check the bank and account number.', 422);
  }
  if (!confirmed) return { accountName: preview.resolvedName, bankName: preview.bankName };
  if (accountName !== preview.resolvedName) throw new WalletError('Account details changed. Review them again.', 409);

  // A payout destination must never replace the tenant's dedicated rent funding account.
  const recipient = await paystack.createTransferRecipient({
    name: preview.resolvedName, bank_code: bankCode, account_number: accountNumber, currency: 'NGN',
  });
  if (!recipient.status || !recipient.data?.recipient_code ||
      recipient.data.details?.account_number !== accountNumber || recipient.data.details.bank_code !== bankCode) {
    throw new WalletError('Paystack couldn’t confirm this bank account. No money was reserved.', 502);
  }

  const reservation = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM wallets WHERE id = ${wallet.id} FOR UPDATE`;
    const duplicate = await tx.walletTransaction.findUnique({ where: { reference } });
    if (duplicate) return { row: duplicate, created: false };
    const current = await tx.wallet.findUniqueOrThrow({ where: { userId } });
    requireOpenWallet(current);
    if (current.balance.minus(current.reservedBalance).lt(kobo / 100)) {
      throw new WalletError('Your available balance changed. Check the amount and try again.', 409);
    }
    await tx.wallet.update({
      where: { id: current.id },
      data: { reservedBalance: { increment: kobo / 100 }, version: { increment: 1 } },
    });
    const row = await tx.walletTransaction.create({
      data: {
        walletId: current.id, userId, type: 'withdrawal', reference, status: 'pending',
        amount: kobo / 100, currency: 'NGN', openingBalance: current.balance, closingBalance: current.balance,
        description: `Withdrawal to ${preview.bankName} •••• ${accountNumber.slice(-4)}`,
      },
    });
    return { row, created: true };
  });
  if (!reservation.created) return result(reservation.row);

  // Do not hold a database lock across a network request. An ambiguous outcome
  // keeps its reservation until verification or a signed transfer event arrives.
  try {
    const transfer = await paystack.initiateTransfer({
      amount: kobo, recipient: recipient.data.recipient_code, reference, reason: 'PropatiBox wallet withdrawal',
    });
    if (transfer.status === false) return settleWalletPayment({ reference, amount: kobo, currency: 'NGN' }, 'failed');
  } catch (error) {
    if (error instanceof PaystackApiError && [400, 401, 403, 422].includes(error.status ?? 0)) {
      return settleWalletPayment({ reference, amount: kobo, currency: 'NGN' }, 'failed');
    }
  }
  return result(await prisma.walletTransaction.findUniqueOrThrow({ where: { reference } }));
}

const providerSchema = z.object({
  reference: z.string().refine(canCheckStatus),
  amount: z.number().int().positive().safe(),
  currency: z.literal('NGN'),
  id: z.union([z.number(), z.string()]).optional(),
  transfer_code: z.string().optional(),
  channel: z.string().optional(),
  metadata: z.unknown(),
});

// Signed webhooks and server verification share the same locked state transition.
// Only a confirmed credit or transfer can change the ledger balance.
export async function settleWalletPayment(raw: unknown, status: WalletTransactionStatus) {
  const data = providerSchema.parse(raw);
  const { reference } = data;
  const deposit = reference.startsWith('wdep-');
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM wallet_transactions WHERE reference = ${reference} FOR UPDATE`;
    const row = await tx.walletTransaction.findUnique({ where: { reference } });
    if (!row || row.type !== (deposit ? 'deposit' : 'withdrawal') ||
        row.currency !== data.currency || !row.amount.times(100).equals(data.amount)) {
      throw new WalletError('Payment details do not match the wallet record.', 409);
    }
    if (deposit && status === 'success') {
      const metadata = z.object({ userId: z.literal(row.userId), walletDeposit: z.literal(true) });
      if (!metadata.safeParse(data.metadata).success) throw new WalletError('Deposit owner mismatch.', 409);
    }
    const debitReversal = !deposit && row.status === 'success' && status === 'reversed';
    const lateDeposit = deposit && row.status === 'failed' && status === 'success';
    if (status === 'pending' || (row.status !== 'pending' && !debitReversal && !lateDeposit)) return result(row);

    await tx.$queryRaw`SELECT id FROM wallets WHERE id = ${row.walletId} FOR UPDATE`;
    const wallet = await tx.wallet.findUniqueOrThrow({ where: { id: row.walletId } });
    if (wallet.userId !== row.userId || wallet.currency !== data.currency) throw new WalletError('Wallet mismatch.', 409);
    const release = !deposit && row.status === 'pending';
    const opening = wallet.balance;
    const closing = debitReversal ? opening.plus(row.amount)
      : status !== 'success' ? opening
      : deposit ? opening.plus(row.amount) : opening.minus(row.amount);
    if (release && (wallet.reservedBalance.lt(row.amount) || closing.isNegative())) {
      throw new WalletError('The wallet reservation could not be reconciled.', 409);
    }
    await tx.wallet.update({
      where: { id: wallet.id },
      data: {
        balance: closing,
        reservedBalance: release ? { decrement: row.amount } : undefined,
        version: { increment: 1 },
      },
    });
    const updated = await tx.walletTransaction.update({
      where: { id: row.id },
      data: {
        status, openingBalance: opening, closingBalance: closing,
        channel: deposit ? data.channel : 'paystack',
        providerRef: data.transfer_code ?? (data.id == null ? undefined : String(data.id)),
      },
    });
    return result(updated);
  });
}

export async function checkWalletPayment(userId: string, reference: string) {
  if (!canCheckStatus(reference)) throw new WalletError('Invalid wallet reference.');
  const row = await prisma.walletTransaction.findUnique({ where: { reference } });
  if (!row || row.userId !== userId) throw new WalletError('Wallet transaction not found.', 404);
  if (row.status !== 'pending') return result(row);
  requireProvider();
  const response = row.type === 'deposit'
    ? await paystack.verifyPayment(reference)
    : await paystack.fetchTransfer(reference);
  if (!response.status || response.data?.reference !== reference) {
    throw new WalletError('Paystack hasn’t confirmed this transaction yet. Check again shortly.', 502);
  }
  const status = response.data.status;
  if (status === 'success' || status === 'reversed') return settleWalletPayment(response.data, status);
  if (['failed', 'abandoned', 'blocked', 'rejected'].includes(status)) return settleWalletPayment(response.data, 'failed');
  return result(row);
}

/** Recover missed callbacks and webhooks without initiating any new transfers. */
export async function reconcileWalletPayments() {
  if (!paystack.isConfigured()) return { checked: 0, settled: 0, errors: 0 };
  const records = await prisma.walletTransaction.findMany({
    where: {
      status: 'pending', updatedAt: { lt: new Date(Date.now() - 120000) },
      OR: [{ reference: { startsWith: 'wdep-' } }, { reference: { startsWith: 'twd-' } }],
    },
    select: { userId: true, reference: true, id: true },
    orderBy: { updatedAt: 'asc' },
    take: 20,
  });
  const counts = { checked: records.length, settled: 0, errors: 0 };
  for (let offset = 0; offset < records.length; offset += 4) {
    await Promise.all(records.slice(offset, offset + 4).map(async record => {
      try {
        const payment = await checkWalletPayment(record.userId, record.reference!);
        if (payment.status !== 'pending') {
          counts.settled++;
          return;
        }
      } catch {
        counts.errors++;
      }
      // Rotate unresolved entries to the back of the queue without releasing a hold.
      await prisma.walletTransaction.updateMany({
        where: { id: record.id, status: 'pending' }, data: { updatedAt: new Date() },
      });
    }));
  }
  return counts;
}
