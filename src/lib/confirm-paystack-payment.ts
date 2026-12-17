import { z } from 'zod';
import { prisma } from './prisma';
import { jsonObjectSchema } from './json-value';
import { getSystemWalletUserId, type WalletTransactionType } from './wallet-service';
import { isConfirmedPayment, jsonRecord } from './tenant-payments';
import { reconcilePaidInvoice } from './invoice-payment';
import { syncShortletBookingPayment } from './shortlet-bookings';

const chargeSchema = z.object({
  reference: z.string().min(1),
  amount: z.number().int().nonnegative().safe(),
  currency: z.string().default('NGN'),
  paid_at: z.string().optional(),
});

/** One atomic settlement path for signed webhooks and server-verified callbacks. */
export async function confirmPaystackPayment(raw: Record<string, unknown>) {
  const charge = chargeSchema.parse(raw);
  const result = await prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM transactions WHERE reference = ${charge.reference} FOR UPDATE`;
      const payment = await tx.transaction.findUnique({ where: { reference: charge.reference } });
      if (!payment) throw new Error('Payment has not been recorded yet.');
      if (
        payment.amount !== BigInt(charge.amount) ||
        (payment.currency || 'NGN') !== charge.currency
      )
        throw new Error('Gateway amount or currency mismatch.');
      if (payment.status === 'refunded') return { id: payment.id, status: payment.status };
      if (isConfirmedPayment(payment.status)) {
        await reconcilePaidInvoice(payment.id, tx);
        return { id: payment.id, status: payment.status };
      }
      const metadata = jsonRecord(raw.metadata);
      const paidAt =
        charge.paid_at && Number.isFinite(Date.parse(charge.paid_at))
          ? new Date(charge.paid_at)
          : new Date();
      const status =
        payment.type === 'sale' && payment.agentId && payment.agentCommission > BigInt(0)
          ? 'commission_held'
          : 'in_escrow';
      await tx.transaction.update({
        where: { id: payment.id },
        data: {
          status,
          paidAt,
          paystackData: jsonObjectSchema.parse({ ...jsonRecord(payment.paystackData), ...raw }),
          ...(status === 'commission_held'
            ? {
                agentCommissionStatus: 'held',
                commissionHoldReason: 'Awaiting deal close verification / dispute window',
              }
            : {}),
        },
      });
      await reconcilePaidInvoice(payment.id, tx);

      const splits: { userId: string; minor: number; type: WalletTransactionType; flow: string }[] =
        [];
      if (metadata.walletDeposit === true && typeof metadata.userId === 'string') {
        if (metadata.userId !== payment.payerId) throw new Error('Wallet deposit owner mismatch.');
        splits.push({
          userId: payment.payerId,
          minor: charge.amount,
          type: 'deposit',
          flow: 'wallet_deposit',
        });
      } else {
        const payee =
          metadata.collectionType === 'managed' && typeof metadata.managedById === 'string'
            ? metadata.managedById
            : payment.payeeId;
        if (payee && payment.payeeAmount)
          splits.push({
            userId: payee,
            minor: Number(payment.payeeAmount),
            type: 'escrow_credit',
            flow: 'property_collection',
          });
        if (payment.agentId && payment.agentCommission > BigInt(0))
          splits.push({
            userId: payment.agentId,
            minor: Number(payment.agentCommission),
            type: 'adjustment',
            flow: 'agent_commission',
          });
        const platform = getSystemWalletUserId();
        if (platform && payment.platformFee > BigInt(0))
          splits.push({
            userId: platform,
            minor: Number(payment.platformFee),
            type: 'adjustment',
            flow: 'platform_fee',
          });
      }
      // Lock wallets in a stable order, avoiding lost updates across unrelated payments.
      for (const split of splits.sort((a, b) => a.userId.localeCompare(b.userId))) {
        await tx.$queryRaw`SELECT id FROM wallets WHERE user_id = ${split.userId} FOR UPDATE`;
        const wallet = await tx.wallet.findUnique({ where: { userId: split.userId } });
        if (!wallet) continue;
        if (wallet.currency !== charge.currency)
          throw new Error('Wallet and payment currencies differ.');
        const amount = split.minor / 100;
        const opening = Number(wallet.balance);
        const closing = Math.round((opening + amount) * 100) / 100;
        await tx.wallet.update({
          where: { id: wallet.id },
          data: { balance: { increment: amount } },
        });
        await tx.walletTransaction.create({
          data: {
            walletId: wallet.id,
            userId: split.userId,
            reference: `${charge.reference}_${split.type}_${split.userId}`,
            type: split.type,
            status: 'success',
            amount,
            currency: charge.currency,
            openingBalance: opening,
            closingBalance: closing,
            providerRef: String(raw.id ?? charge.reference),
            description: `Payment ${charge.reference}`,
            meta: { transactionId: payment.id, reference: charge.reference, flow: split.flow },
          },
        });
      }
      await tx.notification.createMany({
        data: Array.from(
          new Set([payment.payerId, payment.payeeId, ...(payment.agentId ? [payment.agentId] : [])]),
        ).map((userId) => ({
          userId,
          type: 'payment' as const,
          title: 'Payment confirmed',
          body: `Payment ${charge.reference} has been confirmed and recorded.`,
          data: { transactionId: payment.id, reference: charge.reference, messageKey: "paymentConfirmed" },
        })),
      });
      return { id: payment.id, status };
    },
    { maxWait: 10000, timeout: 20000 },
  );
  if (isConfirmedPayment(result.status)) await syncShortletBookingPayment(result.id, 'paid');
  return result;
}
