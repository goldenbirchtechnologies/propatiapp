import { Prisma, type EscrowTransfer } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { paystack, PaystackApiError } from '@/lib/paystack';
import { jsonObjectSchema } from '@/lib/json-value';

type ReleaseTo = 'payee' | 'split';
type ProviderData = Record<string, unknown>;

const TRANSFER_FAILURES = new Set(['failed', 'abandoned', 'blocked', 'rejected']);
const UNKNOWN_SUBMISSION_AFTER_MS = 15 * 60 * 1000;

export class EscrowReleaseError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

function providerReference(transactionId: string, kind: 'payee' | 'agent', attempt: number) {
  return `PROPATI_ESCROW_${transactionId}_${kind}_${attempt}`;
}

function asProviderData(value: unknown): Prisma.InputJsonValue {
  return jsonObjectSchema.parse(value) as Prisma.InputJsonValue;
}

function numberFromKobo(amount: bigint) {
  const value = Number(amount);
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new EscrowReleaseError('The escrow amount is outside the supported payout range.', 422);
  }
  return value;
}

function serializeTransfer(row: EscrowTransfer) {
  return {
    id: row.id,
    transactionId: row.transactionId,
    beneficiaryId: row.beneficiaryId,
    kind: row.kind,
    amount: row.amount.toString(),
    currency: row.currency,
    status: row.status,
    providerReference: row.providerReference,
    transferCode: row.transferCode,
    providerStatus: row.providerStatus,
    failureReason: row.failureReason,
    retryable: row.retryable,
    attemptCount: row.attemptCount,
    initiatedAt: row.initiatedAt?.toISOString() ?? null,
    settledAt: row.settledAt?.toISOString() ?? null,
    reversedAt: row.reversedAt?.toISOString() ?? null,
  };
}

async function payoutAccount(tx: Prisma.TransactionClient, userId: string) {
  const account = await tx.userPaystackAccount.findUnique({
    where: { userId },
    select: { recipientCode: true, status: true },
  });
  if (!account?.recipientCode || account.status !== 'active') {
    throw new EscrowReleaseError('The beneficiary has no verified Paystack payout account.', 409);
  }
  return account.recipientCode;
}

async function prepareEscrowRelease(
  transactionId: string,
  actor: { id: string; role: string },
  releaseTo: ReleaseTo,
) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM transactions WHERE id = ${transactionId} FOR UPDATE`;
    const transaction = await tx.transaction.findUnique({
      where: { id: transactionId },
      select: {
        id: true,
        status: true,
        payerId: true,
        payeeId: true,
        agentId: true,
        amount: true,
        payeeAmount: true,
        agentCommission: true,
        currency: true,
        listingId: true,
        listing: { select: { title: true } },
      },
    });
    if (!transaction) throw new EscrowReleaseError('Transaction not found.', 404);

    const canRelease = actor.role === 'admin'
      || (actor.role === 'landlord' && transaction.payeeId === actor.id)
      || (actor.role === 'agent' && transaction.agentId === actor.id && releaseTo === 'split');
    if (!canRelease) throw new EscrowReleaseError('Not authorized to release this escrow.', 403);

    if (transaction.listingId && actor.role !== 'admin') {
      const agreement = await tx.agreement.findFirst({
        where: { listingId: transaction.listingId, OR: [{ tenantId: transaction.payerId }, { landlordId: transaction.payeeId }] },
        orderBy: { createdAt: 'desc' },
        select: { status: true },
      });
      if (agreement && agreement.status !== 'fully_signed') {
        throw new EscrowReleaseError('Agreement must be fully signed before escrow release.');
      }
    }

    const existing = await tx.escrowTransfer.findMany({ where: { transactionId } });
    if (transaction.status !== 'in_escrow') {
      if (transaction.status === 'released' && existing.length > 0 && existing.every((row) => row.status === 'success')) {
        return { transaction, transferIds: existing.map((row) => row.id) };
      }
      throw new EscrowReleaseError(`Cannot release transaction in ${transaction.status} status.`, 409);
    }

    const targets: Array<{ kind: 'payee' | 'agent'; beneficiaryId: string; amount: bigint }> = [
      { kind: 'payee', beneficiaryId: transaction.payeeId, amount: transaction.payeeAmount ?? transaction.amount },
    ];
    if (releaseTo === 'split' && transaction.agentId && transaction.agentCommission > BigInt(0)) {
      targets.push({ kind: 'agent', beneficiaryId: transaction.agentId, amount: transaction.agentCommission });
    }

    const transferIds: string[] = [];
    for (const target of targets) {
      if (target.amount <= BigInt(0)) throw new EscrowReleaseError('The escrow amount must be greater than zero.', 422);
      const recipientCode = await payoutAccount(tx, target.beneficiaryId);
      const current = existing.find((row) => row.kind === target.kind);
      if (current) {
        if (current.amount !== target.amount || current.beneficiaryId !== target.beneficiaryId) {
          throw new EscrowReleaseError('The existing escrow release does not match this transaction.', 409);
        }
        transferIds.push(current.id);
        continue;
      }
      const key = `escrow:${transactionId}:${target.kind}`;
      const row = await tx.escrowTransfer.create({
        data: {
          transactionId,
          beneficiaryId: target.beneficiaryId,
          kind: target.kind,
          idempotencyKey: key,
          providerReference: providerReference(transactionId, target.kind, 0),
          recipientCode,
          amount: target.amount,
          currency: transaction.currency ?? 'NGN',
        },
      });
      transferIds.push(row.id);
    }
    return { transaction, transferIds };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 15000 });
}

async function claimTransfer(id: string) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.escrowTransfer.findUnique({ where: { id } });
    if (!row || row.status === 'success' || row.status === 'submitted' || row.status === 'submitting') return row;
    const retryableStatus = row.status === 'failed' || row.status === 'reversed';
    if (retryableStatus && !row.retryable) return row;
    const attempt = retryableStatus ? row.attemptCount + 1 : row.attemptCount;
    const claimed = await tx.escrowTransfer.updateMany({
      where: { id, status: row.status, ...(retryableStatus ? { retryable: true } : {}) },
      data: {
        status: 'submitting',
        attemptCount: attempt,
        providerReference: providerReference(row.transactionId, row.kind, attempt),
        retryable: false,
        failureReason: null,
      },
    });
    if (!claimed.count) return tx.escrowTransfer.findUnique({ where: { id } });
    return tx.escrowTransfer.findUnique({ where: { id } });
  });
}

export async function submitEscrowTransfer(id: string) {
  const claimed = await claimTransfer(id);
  if (!claimed || claimed.status !== 'submitting') return claimed;
  try {
    const response = await paystack.initiateTransfer({
      source: 'balance',
      amount: numberFromKobo(claimed.amount),
      recipient: claimed.recipientCode,
      reference: claimed.providerReference,
      reason: `PropatiBox escrow release (${claimed.kind})`,
    });
    const providerData = response.data as unknown as ProviderData;
    const providerStatus = String(response.data?.status || 'pending');
    if (!response.status || !response.data?.transfer_code) {
      await prisma.escrowTransfer.updateMany({
        where: { id, status: 'submitting' },
        data: { status: 'failed', retryable: true, providerStatus, providerResponse: asProviderData(providerData), failureReason: response.message || 'Paystack rejected the transfer.' },
      });
    } else if (TRANSFER_FAILURES.has(providerStatus)) {
      await prisma.escrowTransfer.updateMany({
        where: { id, status: 'submitting' },
        data: { status: 'failed', retryable: true, transferCode: response.data.transfer_code, providerStatus, providerResponse: asProviderData(providerData), failureReason: `Paystack reported the transfer as ${providerStatus}.` },
      });
    } else {
      await prisma.escrowTransfer.updateMany({
        where: { id, status: 'submitting' },
        data: { status: 'submitted', transferCode: response.data.transfer_code, providerStatus, providerResponse: asProviderData(providerData), initiatedAt: new Date(), failureReason: null },
      });
    }
  } catch (error) {
    // The request may have reached Paystack. Keep the deterministic reference
    // and reconcile it before any retry can submit another transfer.
    await prisma.escrowTransfer.updateMany({
      where: { id, status: 'submitting' },
      data: { status: 'submitted', retryable: true, failureReason: error instanceof Error ? error.message : 'Paystack submission could not be confirmed.' },
    });
  }
  return prisma.escrowTransfer.findUnique({ where: { id } });
}

async function settleSource(tx: Prisma.TransactionClient, transactionId: string) {
  const rows = await tx.escrowTransfer.findMany({ where: { transactionId }, select: { status: true } });
  if (!rows.length) return;
  const allSuccessful = rows.every((row) => row.status === 'success');
  await tx.transaction.updateMany({
    where: { id: transactionId, status: { in: ['in_escrow', 'released'] } },
    data: { status: allSuccessful ? 'released' : 'in_escrow', updatedAt: new Date() },
  });
}

export async function applyEscrowTransferStatus(params: {
  providerReference?: string;
  transferCode?: string;
  providerStatus: string;
  data: ProviderData;
}) {
  if (!params.providerReference && !params.transferCode) return { found: false, updated: false };
  const row = await prisma.escrowTransfer.findFirst({ where: params.providerReference ? { providerReference: params.providerReference } : { transferCode: params.transferCode } });
  if (!row) return { found: false, updated: false };
  const amount = Number(params.data.amount);
  if (Number.isFinite(amount) && amount !== Number(row.amount)) {
    console.error('[escrow-release] provider amount mismatch', { id: row.id, expected: row.amount.toString(), received: amount });
    return { found: true, updated: false };
  }
  const currency = params.data.currency;
  if (typeof currency === 'string' && currency !== row.currency) {
    console.error('[escrow-release] provider currency mismatch', { id: row.id, expected: row.currency, received: currency });
    return { found: true, updated: false };
  }

  const status = params.providerStatus === 'success'
    ? 'success'
    : params.providerStatus === 'reversed'
      ? 'reversed'
      : TRANSFER_FAILURES.has(params.providerStatus) ? 'failed' : null;
  const updated = await prisma.$transaction(async (tx) => {
    const where: Prisma.EscrowTransferWhereInput = status === 'success'
      ? { id: row.id, status: { in: ['pending', 'submitting', 'submitted', 'failed'] } }
      : status === 'reversed'
        ? { id: row.id, status: { in: ['success', 'submitting', 'submitted'] } }
        : status === 'failed'
          ? { id: row.id, status: { in: ['pending', 'submitting', 'submitted'] } }
          : { id: row.id };
    const changed = status
      ? await tx.escrowTransfer.updateMany({
          where,
          data: {
            status,
            providerStatus: params.providerStatus,
            providerResponse: asProviderData(params.data),
            transferCode: typeof params.data.transfer_code === 'string' ? params.data.transfer_code : undefined,
            retryable: status === 'failed' || status === 'reversed',
            failureReason: status === 'success' ? null : String(params.data.reason || params.data.gateway_response || `Paystack reported ${params.providerStatus}.`),
            settledAt: status === 'success' ? new Date() : undefined,
            reversedAt: status === 'reversed' ? new Date() : undefined,
          },
        })
      : await tx.escrowTransfer.updateMany({ where: { id: row.id }, data: { providerStatus: params.providerStatus, providerResponse: asProviderData(params.data) } });
    if (changed.count > 0) {
      await settleSource(tx, row.transactionId);
      if (status) {
        await tx.notification.create({
          data: {
            userId: row.beneficiaryId,
            type: 'payment',
            title: status === 'success' ? (row.kind === 'agent' ? 'Commission released' : 'Funds released') : 'Escrow transfer needs attention',
            body: status === 'success'
              ? `₦${(Number(row.amount) / 100).toLocaleString()} has been confirmed by Paystack.`
              : `The ₦${(Number(row.amount) / 100).toLocaleString()} escrow transfer is ${status}.`,
            data: { transactionId: row.transactionId, escrowTransferId: row.id, providerReference: row.providerReference, status },
          },
        });
      }
    }
    return changed.count > 0;
  });
  return { found: true, updated };
}

export async function reconcileEscrowTransfer(id: string, force = false) {
  const row = await prisma.escrowTransfer.findUnique({ where: { id } });
  if (!row) return null;
  if (!force && (row.status === 'success' || row.status === 'reversed')) return row;
  try {
    const verified = await paystack.fetchTransfer(row.providerReference);
    await applyEscrowTransferStatus({ providerReference: row.providerReference, transferCode: verified.data.transfer_code, providerStatus: verified.data.status, data: verified.data as unknown as ProviderData });
  } catch (error) {
    const oldEnough = Date.now() - row.updatedAt.getTime() > UNKNOWN_SUBMISSION_AFTER_MS;
    if (error instanceof PaystackApiError && error.status === 404 && oldEnough) {
      await prisma.escrowTransfer.updateMany({ where: { id, providerReference: row.providerReference, status: { in: ['submitting', 'submitted'] } }, data: { status: 'failed', retryable: true, failureReason: 'Paystack did not create a transfer for this reference.' } });
    } else {
      await prisma.escrowTransfer.updateMany({ where: { id, status: { in: ['submitting', 'submitted'] } }, data: { retryable: true, failureReason: 'Transfer status confirmation is temporarily unavailable; the reference is protected from duplicate submission.' } });
    }
  }
  return prisma.escrowTransfer.findUnique({ where: { id } });
}

export async function reconcilePendingEscrowTransfers(limit = 40) {
  const rows = await prisma.escrowTransfer.findMany({ where: { status: { in: ['submitting', 'submitted'] }, updatedAt: { lte: new Date(Date.now() - 2 * 60 * 1000) }, }, orderBy: { updatedAt: 'asc' }, take: limit, select: { id: true } });
  const results: Array<{ id: string; status: string }> = [];
  for (const row of rows) {
    const result = await reconcileEscrowTransfer(row.id);
    if (result) results.push({ id: row.id, status: result.status });
  }
  return results;
}

export async function reconcileRecentEscrowTransfers(limit = 25) {
  const rows = await prisma.escrowTransfer.findMany({ where: { status: 'success', settledAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } }, orderBy: { settledAt: 'asc' }, take: limit, select: { id: true } });
  const results: Array<{ id: string; status: string }> = [];
  for (const row of rows) {
    const result = await reconcileEscrowTransfer(row.id, true);
    if (result) results.push({ id: row.id, status: result.status });
  }
  return results;
}

export async function releaseEscrow(transactionId: string, actor: { id: string; role: string }, releaseTo: ReleaseTo) {
  const prepared = await prepareEscrowRelease(transactionId, actor, releaseTo);
  const transfers = await Promise.all(prepared.transferIds.map((id) => submitEscrowTransfer(id)));
  return {
    transactionId,
    transaction: { id: prepared.transaction.id, status: prepared.transaction.status, amount: prepared.transaction.amount.toString() },
    transfers: transfers.filter(Boolean).map((row) => serializeTransfer(row!)),
  };
}

