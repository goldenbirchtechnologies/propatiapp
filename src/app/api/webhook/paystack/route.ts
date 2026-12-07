import { z } from 'zod';
import { jsonObjectSchema } from '@/lib/json-value';
import type { Prisma } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { prisma } from '@/lib/prisma';
import { getSystemWalletUserId, type WalletTransactionType } from '@/lib/wallet-service';
import { syncShortletBookingPayment } from '@/lib/shortlet-bookings';
import { applyProviderTransferStatus } from '@/lib/agent-withdrawals';

const chargeSchema = z.object({
  reference: z.string().min(1), amount: z.number().int().nonnegative(),
  currency: z.string().optional(), gateway_response: z.string().nullish(),
  metadata: z.object({ collectionType: z.string().optional(), managedById: z.string().optional(), type: z.string().optional(), walletDeposit: z.boolean().optional(), userId: z.string().optional() }).nullish(),
});
const transferSchema = z.object({ reference: z.string().min(1), amount: z.number().int().nonnegative(), transfer_code: z.string().optional(), reason: z.string().nullish() });

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const signature = request.headers.get('x-paystack-signature');
  if (!signature) {
    console.error('[Webhook] No Paystack signature header');
    return NextResponse.json({ error: 'Missing signature' }, { status: 400 });
  }

  const body = await request.text();
  const secrets = [
    process.env.PAYSTACK_SECRET_KEY,
    process.env.PAYSTACK_WEBHOOK_SECRET,
  ].filter((value): value is string => Boolean(value));
  if (secrets.length === 0) {
    console.error('[Webhook] PAYSTACK_SECRET_KEY not configured');
    return NextResponse.json({ error: 'Webhook not configured' }, { status: 500 });
  }

  const signatureBuffer = Buffer.from(signature, 'utf8');
  const validSignature = secrets.some((secret) => {
    const expected = Buffer.from(
      crypto.createHmac('sha512', secret).update(body).digest('hex'),
      'utf8',
    );
    return (
      signatureBuffer.length === expected.length &&
      crypto.timingSafeEqual(signatureBuffer, expected)
    );
  });
  if (!validSignature) {
    console.error('[Webhook] Invalid Paystack signature');
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }

  let event;
  try {
    event = JSON.parse(body);
  } catch (error) {
    console.error('[Webhook] Invalid JSON payload:', error);
    return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
  }

  console.log(`[Webhook] Received Paystack event: ${event.event}`);

  try {
    switch (event.event) {
      case 'charge.success':
        await handleChargeSuccess(event.data);
        break;
      case 'charge.failed':
        await handleChargeFailed(event.data);
        break;
      case 'transfer.success':
        await handleAgentWithdrawalTransfer(event.event, event.data);
        await handleTransferSuccess(event.data);
        break;
      case 'transfer.failed':
        await handleAgentWithdrawalTransfer(event.event, event.data);
        await handleTransferFailed(event.data);
        break;
      case 'transfer.reversed':
        await handleAgentWithdrawalTransfer(event.event, event.data);
        break;
      case 'charge.dispute.create':
        await handleDisputeCreate(event.data);
        break;
      case 'charge.dispute.resolve':
        await handleDisputeResolve(event.data);
        break;
      case 'subscription.create':
      case 'subscription.disable':
      case 'subscription.not_renew':
        await handleSubscriptionEvent(event.event, event.data);
        break;
      default:
        console.log(`[Webhook] Unhandled Paystack event: ${event.event}`);
    }

    return NextResponse.json({ received: true, event: event.event });
  } catch (error) {
    console.error('[Webhook] Error processing Paystack webhook:', error);
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}

async function handleChargeSuccess(data: Record<string, unknown>) {
  const { reference, amount, currency, metadata } = chargeSchema.parse(data);
  const safeMeta = jsonObjectSchema.parse(metadata || {});

  const transaction = await prisma.transaction.findUnique({
    where: { reference },
    include: { listing: true, payer: true, payee: true, agent: true },
  });

  if (!transaction) {
    console.error(`Transaction not found for reference: ${reference}`);
    return;
  }

  if (transaction.status === 'in_escrow' || transaction.status === 'released') {
    console.log(`Transaction ${reference} already processed`);
    return;
  }

  const isManaged = metadata?.collectionType === 'managed';
  const agentCommissionKobo = Number(transaction.agentCommission || 0);
  const platformFeeKobo = Number(transaction.platformFee || 0);
  const payeeAmountKobo = Number(transaction.payeeAmount || 0);
  const amountNaira = Number(amount) / 100;

  await prisma.transaction.update({
    where: { id: transaction.id },
    data: { status: 'in_escrow', paystackData: jsonObjectSchema.parse(data), updatedAt: new Date() },
  });
  await syncShortletBookingPayment(transaction.id, 'paid');

  await prisma.notification.create({
    data: { userId: transaction.payerId, type: 'payment', title: 'Payment Successful', body: `Your payment of ₦${amountNaira.toLocaleString()} has been received and is held in escrow. Please confirm receipt.`, data: { transactionId: transaction.id, reference, action: 'confirm_payment' } },
  });
  if (transaction.payeeId) { await prisma.notification.create({
    data: { userId: transaction.payeeId, type: 'payment', title: 'Payment Received in Escrow', body: `₦${amountNaira.toLocaleString()} has been paid and is held in escrow. Please confirm receipt.`, data: { transactionId: transaction.id, reference, action: 'confirm_payment' } },
  });
  if (transaction.agentId) {
    await prisma.notification.create({
      data: { userId: transaction.agentId, type: 'payment', title: 'Commission Held', body: `A payment of ₦${amountNaira.toLocaleString()} was made. Your commission of ₦${(agentCommissionKobo / 100).toLocaleString()} is held until the deal is confirmed closed.`, data: { transactionId: transaction.id, reference } },
    });
  }

  // Wallet splits
  const splits: Array<{ userId: string; amountNaira: number; type: WalletTransactionType; currency: string; description: string; meta: Prisma.InputJsonObject }> = [];
  if (isManaged && metadata?.managedById) {
    splits.push({
      userId: String(metadata.managedById),
      amountNaira: payeeAmountKobo / 100,
      type: 'escrow_credit',
      currency: currency || 'NGN',
      description: `Managed collection for ${reference}`,
      meta: { reference, transactionId: transaction.id, flow: 'managed_collection' },
    });
  } else if (!isManaged && transaction.payeeId) {
    splits.push({
      userId: transaction.payeeId,
      amountNaira: payeeAmountKobo / 100,
      type: 'escrow_credit',
      currency: currency || 'NGN',
      description: `Direct collection for ${reference}`,
      meta: { reference, transactionId: transaction.id, flow: 'direct_collection' },
    });
  }
  if (agentCommissionKobo > 0 && transaction.agentId) {
    splits.push({
      userId: transaction.agentId,
      amountNaira: agentCommissionKobo / 100,
      type: 'adjustment',
      currency: currency || 'NGN',
      description: `Agent commission for ${reference}`,
      meta: { reference, transactionId: transaction.id, flow: 'agent_commission' },
    });

    // For sale transactions, mark commission as held; release tasks are handled by close/release endpoints.
    if (String(metadata?.type).toLowerCase() === 'sale' || transaction.type === 'sale') {
      await prisma.transaction.update({
        where: { id: transaction.id },
        data: { status: 'commission_held', agentCommissionStatus: 'held', commissionHoldReason: 'Awaiting deal close verification / dispute window' },
      });
    }
  }
  const platformSystemUserId = getSystemWalletUserId();
  if (platformFeeKobo > 0 && platformSystemUserId) {
    splits.push({
      userId: platformSystemUserId,
      amountNaira: platformFeeKobo / 100,
      type: 'adjustment',
      currency: currency || 'NGN',
      description: `Platform fee for ${reference}`,
      meta: { reference, transactionId: transaction.id, flow: 'platform_fee' },
    });
  }


  if (splits.length > 0) {
    await prisma.$transaction(async (tx) => {
      for (const split of splits) {
        const wallet = await tx.wallet.findUnique({ where: { userId: split.userId } });
        const walletId = wallet?.id;
        if (!walletId) continue;
        const current = wallet ? Number(wallet.balance) : 0;
        const closing = current + split.amountNaira;
        await tx.wallet.update({ where: { id: walletId }, data: { balance: closing } });
        await tx.walletTransaction.create({
          data: { walletId, userId: split.userId, reference: `${reference}_${split.type}_${split.userId}`, type: split.type as WalletTransactionType, status: 'success', amount: split.amountNaira, currency: split.currency, openingBalance: current, closingBalance: closing, description: split.description, providerRef: String(data.id), meta: split.meta },
        });
      }
    });
  }

  if (metadata?.walletDeposit && metadata?.userId) {
    const wallet = await prisma.wallet.findUnique({ where: { userId: metadata.userId } });
    if (wallet) {
      const opening = Number(wallet.balance);
      const closing = opening + amountNaira;
      await prisma.$transaction([
        prisma.wallet.update({ where: { id: wallet.id }, data: { balance: closing } }),
        prisma.walletTransaction.upsert({
          where: { reference },
          update: { status: 'success', providerRef: String(data.id), meta: safeMeta },
          create: { walletId: wallet.id, userId: metadata.userId, reference, type: 'deposit', status: 'success', amount: amountNaira, openingBalance: opening, closingBalance: closing, providerRef: String(data.id), description: 'Wallet top-up', meta: safeMeta },
        }),
      ]);
    }
  }

  console.log(`Transaction ${reference} moved to IN_ESCROW with wallets split`);
}

async function handleChargeFailed(data: Record<string, unknown>) {
  const { reference, amount, gateway_response } = chargeSchema.parse(data);
  const transaction = await prisma.transaction.findUnique({ where: { reference } });
  if (!transaction) {
    console.error(`Transaction not found for reference: ${reference}`);
    return;
  }
  await prisma.transaction.update({ where: { id: transaction.id }, data: { status: 'failed', paystackData: jsonObjectSchema.parse(data), description: `Failed: ${gateway_response}`, updatedAt: new Date() } });
  await syncShortletBookingPayment(transaction.id, 'failed');
  await prisma.notification.create({
    data: { userId: transaction.payerId, type: 'payment', title: 'Payment Failed', body: `Your payment of ₦${(amount / 100).toLocaleString()} failed: ${gateway_response}`, data: { transactionId: transaction.id, reference } },
  });
  console.log(`Transaction ${reference} marked as FAILED`);
}

async function handleTransferSuccess(data: Record<string, unknown>) {
  const { reference, amount, transfer_code } = transferSchema.parse(data);
  console.log(`[Webhook] Transfer successful: ${reference} - ₦${(amount / 100).toLocaleString()}`);

  await prisma.$transaction(async (tx) => {
    const transactions = await tx.transaction.findMany({
      where: { status: 'in_escrow', paystackData: { path: ['transfer_reference'], equals: reference } },
      take: 1,
    });

    if (transactions.length > 0) {
      const transaction = transactions[0];
      await tx.transaction.update({
        where: { id: transaction.id },
        data: { status: 'released', paystackData: { ...transaction.paystackData as object, transfer: jsonObjectSchema.parse(data) }, updatedAt: new Date() },
      });
      if (transaction.payeeId) { await tx.notification.create({
        data: { userId: transaction.payeeId, type: 'payment', title: 'Funds Transferred', body: `₦${(amount / 100).toLocaleString()} has been successfully transferred to your account.`, data: { transactionId: transaction.id, transferCode: transfer_code } },
      });
      }
      console.log(`[Webhook] Transaction ${transaction.id} marked as RELEASED`);
    }
  });
}

async function handleAgentWithdrawalTransfer(
  event: string,
  data: Record<string, unknown>,
) {
  const providerStatus =
    event === 'transfer.success'
      ? 'success'
      : event === 'transfer.reversed'
        ? 'reversed'
        : event === 'transfer.failed'
          ? 'failed'
          : String(data.status || '');

  if (!providerStatus) return;

  await applyProviderTransferStatus({
    reference:
      typeof data.reference === 'string' ? data.reference : undefined,
    providerStatus,
    transferCode:
      typeof data.transfer_code === 'string' ? data.transfer_code : null,
    eventType: event,
    data,
  });
}

async function handleTransferFailed(data: Record<string, unknown>) {
  const { reference, amount, reason } = transferSchema.parse(data);
  console.error(`[Webhook] Transfer failed: ${reference} - ${reason}`);

  await prisma.$transaction(async (tx) => {
    const transactions = await tx.transaction.findMany({
      where: { status: 'in_escrow', paystackData: { path: ['transfer_reference'], equals: reference } },
      take: 1,
    });

    if (transactions.length > 0) {
      const transaction = transactions[0];
      if (transaction.payeeId) { await tx.notification.create({
        data: { userId: transaction.payeeId, type: 'payment', title: 'Transfer Failed', body: `A transfer of ₦${(amount / 100).toLocaleString()} failed: ${reason}`, data: { transactionId: transaction.id, reference } },
      });
      }
    }
  }); }
}

async function handleDisputeCreate(data: Record<string, unknown>) {
  console.log('[Webhook] Dispute created', data.reference);
}

async function handleDisputeResolve(data: Record<string, unknown>) {
  console.log('[Webhook] Dispute resolved', data.reference);
}

async function handleSubscriptionEvent(event: string, data: Record<string, unknown>) {
  console.log(`[Webhook] Subscription event: ${event}`, data.reference);
}
