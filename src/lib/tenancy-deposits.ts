import { randomUUID } from 'crypto';
import { prisma } from '@/lib/prisma';
import { paystack } from '@/lib/paystack';

export const TENANCY_DEPOSIT_STATUS = {
  held: 'held',
  refundRequested: 'refund_requested',
  refundPending: 'refund_pending',
  refundFailed: 'refund_failed',
  refunded: 'refunded',
} as const;

export type TenancyDepositStatus = (typeof TENANCY_DEPOSIT_STATUS)[keyof typeof TENANCY_DEPOSIT_STATUS];

function canRequestRefund(status: string) {
  return status === TENANCY_DEPOSIT_STATUS.held || status === TENANCY_DEPOSIT_STATUS.refundFailed;
}

function canApproveRefund(status: string) {
  return status === TENANCY_DEPOSIT_STATUS.held ||
    status === TENANCY_DEPOSIT_STATUS.refundRequested ||
    status === TENANCY_DEPOSIT_STATUS.refundFailed;
}

function publicDeposit(deposit: {
  id: string;
  agreementId: string;
  transactionId: string;
  tenantId: string;
  landlordId: string;
  amount: bigint;
  refundAmount: bigint;
  refundedAmount: bigint;
  deductionAmount: bigint;
  currency: string;
  status: string;
  refundReason: string | null;
  failureReason: string | null;
  providerRefundStatus: string | null;
  refundRequestedAt: Date | null;
  refundInitiatedAt: Date | null;
  refundedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    ...deposit,
    amount: Number(deposit.amount),
    refundAmount: Number(deposit.refundAmount),
    refundedAmount: Number(deposit.refundedAmount),
    deductionAmount: Number(deposit.deductionAmount),
  };
}

export async function getTenancyDeposit(id: string) {
  return prisma.tenancySecurityDeposit.findUnique({
    where: { id },
    include: {
      agreement: { select: { id: true, status: true, startDate: true, endDate: true } },
      transaction: { select: { id: true, reference: true, paystackRef: true, status: true } },
    },
  });
}

export function canViewTenancyDeposit(
  deposit: { tenantId: string; landlordId: string },
  user: { id: string; role: string },
) {
  return user.role === 'admin' || deposit.tenantId === user.id || deposit.landlordId === user.id;
}

export function serializeTenancyDeposit(deposit: Parameters<typeof publicDeposit>[0] | null) {
  return deposit ? publicDeposit(deposit) : null;
}

export async function requestTenancyDepositRefund(params: {
  id: string;
  tenantId: string;
  reason?: string;
}) {
  const deposit = await prisma.tenancySecurityDeposit.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      tenantId: true,
      landlordId: true,
      status: true,
      amount: true,
      currency: true,
      agreement: { select: { status: true, endDate: true } },
    },
  });
  if (!deposit) throw new Error('DEPOSIT_NOT_FOUND');
  if (deposit.tenantId !== params.tenantId) throw new Error('FORBIDDEN');
  const tenancyEnded = ['terminated', 'expired'].includes(deposit.agreement.status) || Boolean(deposit.agreement.endDate && deposit.agreement.endDate <= new Date());
  if (!tenancyEnded) throw new Error('TENANCY_ACTIVE');
  if (!canRequestRefund(deposit.status)) {
    throw new Error('DEPOSIT_NOT_REFUNDABLE');
  }

  const updated = await prisma.tenancySecurityDeposit.update({
    where: { id: deposit.id },
    data: {
      status: TENANCY_DEPOSIT_STATUS.refundRequested,
      refundRequestedAt: new Date(),
      refundReason: params.reason?.trim().slice(0, 500) || null,
      failureReason: null,
    },
  });

  await prisma.notification.create({
    data: {
      userId: deposit.landlordId,
      type: 'payment',
      title: 'Caution deposit refund requested',
      body: 'The tenant has requested the release of their caution deposit. Review and approve the refund in PropatiBox.',
      data: { depositId: deposit.id, messageKey: 'cautionDepositRefundRequested' },
    },
  });

  return publicDeposit(updated);
}

/**
 * Approve a full caution refund. Deductions are deliberately not silently
 * netted here: they need a separate evidence/dispute workflow before any
 * amount is released to a landlord.
 */
export async function approveTenancyDepositRefund(params: {
  id: string;
  actorId: string;
  actorRole: string;
}) {
  const deposit = await prisma.tenancySecurityDeposit.findUnique({
    where: { id: params.id },
    include: {
      transaction: { select: { id: true, reference: true, paystackRef: true, status: true, listing: { select: { title: true } } } },
    },
  });
  if (!deposit) throw new Error('DEPOSIT_NOT_FOUND');
  if (params.actorRole !== 'admin' && deposit.landlordId !== params.actorId) throw new Error('FORBIDDEN');
  if (!canApproveRefund(deposit.status)) {
    throw new Error('DEPOSIT_NOT_REFUNDABLE');
  }
  if (deposit.deductionAmount > BigInt(0)) throw new Error('DEDUCTIONS_REQUIRE_REVIEW');

  const providerTransaction = deposit.transaction.paystackRef || deposit.transaction.reference;
  if (!providerTransaction) throw new Error('PAYSTACK_REFERENCE_MISSING');

  const refundReference = `PROPATI_CAUTION_REFUND_${deposit.id}_${randomUUID()}`.toUpperCase();
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM tenancy_security_deposits WHERE id = ${deposit.id} FOR UPDATE`;
    const current = await tx.tenancySecurityDeposit.findUnique({ where: { id: deposit.id } });
    if (!current || !canApproveRefund(current.status)) {
      throw new Error('DEPOSIT_NOT_REFUNDABLE');
    }
    await tx.tenancySecurityDeposit.update({
      where: { id: deposit.id },
      data: {
        status: TENANCY_DEPOSIT_STATUS.refundPending,
        refundAmount: current.amount,
        deductionAmount: BigInt(0),
        providerRefundReference: refundReference,
        providerRefundStatus: 'pending',
        refundInitiatedAt: new Date(),
        failureReason: null,
      },
    });
  });

  try {
    const result = await paystack.createRefund({
      transaction: providerTransaction,
      amount: Number(deposit.amount),
      currency: deposit.currency,
      reference: refundReference,
      customer_note: 'Your PropatiBox caution deposit refund has been initiated.',
      merchant_note: `Full caution deposit refund for ${deposit.transaction.listing?.title || 'tenancy'}`,
    });
    const providerData = result?.data && typeof result.data === 'object' ? result.data as Record<string, unknown> : {};
    const providerStatus = typeof providerData.status === 'string' ? providerData.status : 'pending';
    const providerId = providerData.id == null ? undefined : String(providerData.id);

    await prisma.tenancySecurityDeposit.update({
      where: { id: deposit.id },
      data: {
        providerRefundId: providerId,
        providerRefundStatus: providerStatus,
        ...(result?.status === false ? {
          status: TENANCY_DEPOSIT_STATUS.refundFailed,
          failureReason: result?.message || 'Paystack rejected the refund request.',
        } : {}),
      },
    });

    if (result?.status === false) throw new Error(result.message || 'PAYSTACK_REFUND_FAILED');
    if (['processed', 'success', 'successful'].includes(providerStatus.toLowerCase())) {
      await reconcileTenancyDepositRefund('refund.processed', { ...providerData, reference: refundReference });
    }
    const refreshed = await getTenancyDeposit(deposit.id);
    return serializeTenancyDeposit(refreshed);
  } catch (error) {
    await prisma.tenancySecurityDeposit.updateMany({
      where: { id: deposit.id, status: TENANCY_DEPOSIT_STATUS.refundPending },
      data: { status: TENANCY_DEPOSIT_STATUS.refundFailed, failureReason: error instanceof Error ? error.message : 'Paystack refund failed.' },
    });
    throw error;
  }
}

export async function reconcileTenancyDepositRefund(event: string, data: Record<string, unknown>) {
  const candidateReferences = [
    data.reference,
    data.refund_reference,
    data.merchant_reference,
    data.transaction_reference,
  ].filter((value): value is string => typeof value === 'string' && value.length > 0);

  let deposit = candidateReferences.length
    ? await prisma.tenancySecurityDeposit.findFirst({ where: { providerRefundReference: { in: candidateReferences } } })
    : null;

  if (!deposit) {
    const transactionReference = typeof data.transaction_reference === 'string' ? data.transaction_reference : null;
    if (transactionReference) {
      const transaction = await prisma.transaction.findFirst({ where: { OR: [{ reference: transactionReference }, { paystackRef: transactionReference }] }, select: { id: true } });
      if (transaction) deposit = await prisma.tenancySecurityDeposit.findUnique({ where: { transactionId: transaction.id } });
    }
  }
  if (!deposit) return false;

  const failed = ['refund.failed', 'refund.needs-attention'].includes(event) || String(data.status || '').toLowerCase() === 'failed';
  if (failed) {
    await prisma.tenancySecurityDeposit.update({
      where: { id: deposit.id },
      data: {
        status: TENANCY_DEPOSIT_STATUS.refundFailed,
        providerRefundStatus: event,
        failureReason: typeof data.message === 'string' ? data.message.slice(0, 500) : 'Paystack could not complete the refund.',
      },
    });
    return true;
  }

  if (!['refund.processed', 'refund.success', 'processed', 'success'].includes(event) && String(data.status || '').toLowerCase() !== 'processed') return true;

  await prisma.$transaction(async (tx) => {
    const current = await tx.tenancySecurityDeposit.findUnique({ where: { id: deposit!.id } });
    if (!current || current.status === TENANCY_DEPOSIT_STATUS.refunded) return;
    await tx.tenancySecurityDeposit.update({
      where: { id: current.id },
      data: {
        status: TENANCY_DEPOSIT_STATUS.refunded,
        refundedAmount: current.refundAmount,
        providerRefundStatus: 'processed',
        refundedAt: new Date(),
        failureReason: null,
      },
    });
    await tx.transaction.update({ where: { id: current.transactionId }, data: { status: 'refunded' } });
    await tx.notification.createMany({
      data: [
        {
          userId: current.tenantId,
          type: 'payment',
          title: 'Caution deposit refunded',
          body: `Your caution deposit refund of ₦${(Number(current.refundAmount) / 100).toLocaleString()} has been processed.`,
          data: { depositId: current.id, transactionId: current.transactionId, messageKey: 'cautionDepositRefunded' },
        },
        {
          userId: current.landlordId,
          type: 'payment',
          title: 'Caution deposit refund completed',
          body: 'The tenant caution deposit has been returned through Paystack.',
          data: { depositId: current.id, transactionId: current.transactionId, messageKey: 'cautionDepositRefunded' },
        },
      ],
    });
  });
  return true;
}
