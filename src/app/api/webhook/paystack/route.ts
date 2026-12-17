import { alertData } from '@/i18n/alert-data';
import { z } from 'zod';
import { jsonObjectSchema } from '@/lib/json-value';
import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { prisma } from '@/lib/prisma';
import { syncShortletBookingPayment } from '@/lib/shortlet-bookings';
import { applyProviderTransferStatus } from '@/lib/agent-withdrawals';
import { confirmPaystackPayment } from '@/lib/confirm-paystack-payment';
import { canCheckStatus } from '@/lib/tenant-wallet';
import { settleWalletPayment } from '@/lib/wallet-payments';
import { jsonRecord } from '@/lib/tenant-payments';
import { applyEscrowTransferStatus } from '@/lib/escrow-release';
import { confirmElectricityPayment, failElectricityPayment } from '@/lib/electricity/service';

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
    const reference = event.data?.reference;
    if (typeof reference === 'string' && reference.startsWith('PBILL-')) {
      if (event.event === 'charge.success' || event.event === 'charge.failed') {
        const { verifyBill } = await import('@/lib/billing');
        // Late failure notifications must not override a settled payment.
        const status = await verifyBill(reference);
        if (status === 'pending') {
          return NextResponse.json({ received: false }, { status: 503 });
        }
      }
      return NextResponse.json({ received: true });
    }
    if (typeof reference === 'string' && canCheckStatus(reference)) {
      const deposit = reference.startsWith('wdep-');
      const prefix = deposit ? 'charge.' : 'transfer.';
      if (event.event === prefix + 'success') await settleWalletPayment(event.data, 'success');
      if (event.event === prefix + 'failed') await settleWalletPayment(event.data, 'failed');
      if (!deposit && event.event === 'transfer.reversed') await settleWalletPayment(event.data, 'reversed');
      return NextResponse.json({ received: true, event: event.event });
    }
    switch (event.event) {
      case 'charge.success':
        await handleChargeSuccess(event.data);
        break;
      case 'charge.failed':
        await handleChargeFailed(event.data);
        break;
      case 'transfer.success':
        await handleAgentWithdrawalTransfer(event.event, event.data);
        if (!(await handleEscrowTransferEvent(event.event, event.data))) await handleTransferSuccess(event.data);
        break;
      case 'transfer.failed':
        await handleAgentWithdrawalTransfer(event.event, event.data);
        if (!(await handleEscrowTransferEvent(event.event, event.data))) await handleTransferFailed(event.data);
        break;
      case 'transfer.reversed':
        await handleAgentWithdrawalTransfer(event.event, event.data);
        await handleEscrowTransferEvent(event.event, event.data);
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

async function handleEscrowTransferEvent(event: string, data: Record<string, unknown>) {
  const reference = typeof data.reference === 'string' ? data.reference : undefined;
  const transferCode = typeof data.transfer_code === 'string' ? data.transfer_code : undefined;
  if (!reference?.startsWith('PROPATI_ESCROW_') && !transferCode) return false;
  const providerStatus = event === 'transfer.success'
    ? 'success'
    : event === 'transfer.reversed'
      ? 'reversed'
      : String(data.status || 'failed');
  const result = await applyEscrowTransferStatus({ providerReference: reference, transferCode, providerStatus, data });
  return result.found;
}

async function handleChargeSuccess(data: Record<string, unknown>) {
  const reference = typeof data.reference === 'string' ? data.reference : '';
  if (reference.startsWith('ELECTRICITY_')) {
    const result = await confirmElectricityPayment(data);
    if (result.found) return;
  }
  await confirmPaystackPayment(data);
}

async function handleChargeFailed(data: Record<string, unknown>) {
  const { reference, amount, gateway_response } = chargeSchema.parse(data);
  if (reference.startsWith('ELECTRICITY_') && (await failElectricityPayment(data))) return;
  const transaction = await prisma.transaction.findUnique({ where: { reference } });
  if (!transaction) {
    console.error(`Transaction not found for reference: ${reference}`);
    return;
  }
  const failed = await prisma.transaction.updateMany({ where: { id: transaction.id, status: 'pending' }, data: { status: 'failed', paystackData: jsonObjectSchema.parse({ ...jsonRecord(transaction.paystackData), ...data }), description: `Failed: ${gateway_response}`, updatedAt: new Date() } });
  if (!failed.count) return;
  await syncShortletBookingPayment(transaction.id, 'failed');
  await prisma.notification.create({
    data: { userId: transaction.payerId, type: 'payment', title: 'Payment Failed', body: `Your payment of ₦${(amount / 100).toLocaleString()} failed: ${gateway_response}`, data: { alert: alertData('paymentFailed', { amount: amount / 100, reason: gateway_response ?? '' }), transactionId: transaction.id, reference } },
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
        data: { userId: transaction.payeeId, type: 'payment', title: 'Funds Transferred', body: `₦${(amount / 100).toLocaleString()} has been successfully transferred to your account.`, data: { alert: alertData('transferred', { amount: amount / 100 }), transactionId: transaction.id, transferCode: transfer_code } },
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
        data: { userId: transaction.payeeId, type: 'payment', title: 'Transfer Failed', body: `A transfer of ₦${(amount / 100).toLocaleString()} failed: ${reason}`, data: { alert: alertData('transferFailed', { amount: amount / 100, reason: reason ?? '' }), transactionId: transaction.id, reference } },
      });
      }
    }
  });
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
