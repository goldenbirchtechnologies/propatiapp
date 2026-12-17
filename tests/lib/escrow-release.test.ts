import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  transactionFindUnique: vi.fn(),
  transactionUpdateMany: vi.fn(),
  queryRaw: vi.fn(),
  agreementFindFirst: vi.fn(),
  accountFindUnique: vi.fn(),
  transferFindMany: vi.fn(),
  transferFindUnique: vi.fn(),
  transferFindFirst: vi.fn(),
  transferCreate: vi.fn(),
  transferUpdateMany: vi.fn(),
  notificationCreate: vi.fn(),
  transaction: vi.fn(),
  initiateTransfer: vi.fn(),
  fetchTransfer: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    $transaction: mocks.transaction,
    transaction: {
      findUnique: mocks.transactionFindUnique,
      updateMany: mocks.transactionUpdateMany,
    },
    escrowTransfer: {
      findMany: mocks.transferFindMany,
      findUnique: mocks.transferFindUnique,
      findFirst: mocks.transferFindFirst,
      create: mocks.transferCreate,
      updateMany: mocks.transferUpdateMany,
    },
    userPaystackAccount: { findUnique: mocks.accountFindUnique },
    agreement: { findFirst: mocks.agreementFindFirst },
    notification: { create: mocks.notificationCreate },
  },
}));

const MockPaystackApiError = vi.hoisted(() =>
  class extends Error {
    status?: number;

    constructor(message: string, options?: { status?: number }) {
      super(message);
      this.status = options?.status;
    }
  },
);

vi.mock('@/lib/paystack', () => ({
  PaystackApiError: MockPaystackApiError,
  paystack: {
    initiateTransfer: mocks.initiateTransfer,
    fetchTransfer: mocks.fetchTransfer,
  },
}));

import {
  applyEscrowTransferStatus,
  reconcileEscrowTransfer,
  releaseEscrow,
} from '@/lib/escrow-release';

const transaction = {
  id: 'tx-1',
  status: 'in_escrow',
  payerId: 'tenant-1',
  payeeId: 'landlord-1',
  agentId: 'agent-1',
  amount: BigInt(100000),
  payeeAmount: BigInt(90000),
  agentCommission: BigInt(10000),
  currency: 'NGN',
  listingId: null,
  listing: null,
};

type Transfer = {
  id: string;
  transactionId: string;
  beneficiaryId: string;
  kind: 'payee' | 'agent';
  idempotencyKey: string;
  providerReference: string;
  recipientCode: string;
  amount: bigint;
  currency: string;
  status: 'pending' | 'submitting' | 'submitted' | 'success' | 'failed' | 'reversed';
  attemptCount: number;
  transferCode: string | null;
  providerStatus: string | null;
  providerResponse: Record<string, unknown> | null;
  failureReason: string | null;
  retryable: boolean;
  initiatedAt: Date | null;
  settledAt: Date | null;
  reversedAt: Date | null;
  updatedAt: Date;
};

let rows: Transfer[];
let sourceStatus: string;
let nextId: number;

function newTransfer(data: Omit<Transfer, 'id' | 'updatedAt'>): Transfer {
  return { ...data, id: `transfer-${nextId++}`, updatedAt: new Date() };
}

function configureMocks() {
  rows = [];
  sourceStatus = 'in_escrow';
  nextId = 1;
  mocks.transaction.mockImplementation(async (callback: (tx: unknown) => unknown) =>
    callback({
      $queryRaw: mocks.queryRaw,
      transaction: { findUnique: mocks.transactionFindUnique, updateMany: mocks.transactionUpdateMany },
      agreement: { findFirst: mocks.agreementFindFirst },
      userPaystackAccount: { findUnique: mocks.accountFindUnique },
      escrowTransfer: {
        findMany: mocks.transferFindMany,
        findUnique: mocks.transferFindUnique,
        create: mocks.transferCreate,
        updateMany: mocks.transferUpdateMany,
      },
      notification: { create: mocks.notificationCreate },
    }),
  );
  mocks.queryRaw.mockResolvedValue([]);
  mocks.transactionFindUnique.mockImplementation(async () => ({ ...transaction, status: sourceStatus }));
  mocks.transactionUpdateMany.mockImplementation(async ({ data }: { data: { status: string } }) => {
    sourceStatus = data.status;
    return { count: 1 };
  });
  mocks.agreementFindFirst.mockResolvedValue(null);
  mocks.accountFindUnique.mockImplementation(async ({ where }: { where: { userId: string } }) => ({
    recipientCode: `RCP_${where.userId}`,
    status: 'active',
  }));
  mocks.transferFindMany.mockImplementation(async () => rows);
  mocks.transferFindUnique.mockImplementation(async ({ where }: { where: { id: string } }) =>
    rows.find((row) => row.id === where.id) ?? null,
  );
  mocks.transferFindFirst.mockImplementation(async ({ where }: { where: Record<string, Record<string, string>> }) => {
    const [field, value] = Object.entries(where)[0];
    return rows.find((row) => row[field as keyof Transfer] === value) ?? null;
  });
  mocks.transferCreate.mockImplementation(async ({ data }: { data: Omit<Transfer, 'id' | 'updatedAt'> }) => {
    const row = newTransfer({
      ...data,
      status: 'pending',
      attemptCount: 0,
      transferCode: null,
      providerStatus: null,
      providerResponse: null,
      failureReason: null,
      retryable: false,
      initiatedAt: null,
      settledAt: null,
      reversedAt: null,
    });
    rows.push(row);
    return row;
  });
  mocks.transferUpdateMany.mockImplementation(async ({ where, data }: { where: Record<string, unknown>; data: Partial<Transfer> }) => {
    const matches = (row: Transfer) =>
      row.id === where.id &&
      (!where.status || (typeof where.status === 'object' && where.status !== null && 'in' in where.status
        ? (where.status as { in: string[] }).in.includes(row.status)
        : row.status === where.status)) &&
      (!('retryable' in where) || row.retryable === where.retryable);
    const matched = rows.filter(matches);
    matched.forEach((row) => Object.assign(row, data, { updatedAt: new Date() }));
    return { count: matched.length };
  });
  mocks.notificationCreate.mockResolvedValue({});
  mocks.initiateTransfer.mockResolvedValue({
    status: true,
    message: 'Transfer queued',
    data: {
      transfer_code: 'TRF_1',
      reference: 'provider-reference',
      status: 'pending',
      amount: 90000,
      recipient: 'RCP_landlord-1',
      reason: 'Escrow',
    },
  });
  mocks.fetchTransfer.mockResolvedValue({
    status: true,
    message: 'Transfer found',
    data: {
      transfer_code: 'TRF_1',
      reference: 'provider-reference',
      status: 'success',
      amount: 90000,
      recipient: 'RCP_landlord-1',
      currency: 'NGN',
    },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  configureMocks();
});

describe('canonical escrow release', () => {
  it('creates one verified payee and one verified agent transfer for a split', async () => {
    const result = await releaseEscrow('tx-1', { id: 'agent-1', role: 'agent' }, 'split');

    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.kind)).toEqual(['payee', 'agent']);
    expect(rows.map((row) => row.recipientCode)).toEqual(['RCP_landlord-1', 'RCP_agent-1']);
    expect(result.transfers).toHaveLength(2);
    expect(mocks.initiateTransfer).toHaveBeenCalledTimes(2);
  });

  it('rejects a beneficiary without an active verified payout account', async () => {
    mocks.accountFindUnique.mockResolvedValue({ recipientCode: 'RCP_landlord-1', status: 'pending' });

    await expect(
      releaseEscrow('tx-1', { id: 'landlord-1', role: 'landlord' }, 'payee'),
    ).rejects.toThrow('verified Paystack payout account');
    expect(mocks.transferCreate).not.toHaveBeenCalled();
    expect(mocks.initiateTransfer).not.toHaveBeenCalled();
  });

  it('does not submit duplicate transfers when the release is retried', async () => {
    await releaseEscrow('tx-1', { id: 'landlord-1', role: 'landlord' }, 'payee');
    const firstReference = rows[0].providerReference;
    await releaseEscrow('tx-1', { id: 'landlord-1', role: 'landlord' }, 'payee');

    expect(rows).toHaveLength(1);
    expect(rows[0].providerReference).toBe(firstReference);
    expect(mocks.transferCreate).toHaveBeenCalledTimes(1);
    expect(mocks.initiateTransfer).toHaveBeenCalledTimes(1);
  });

  it('marks failed transfers retryable and changes the provider reference on retry', async () => {
    await releaseEscrow('tx-1', { id: 'landlord-1', role: 'landlord' }, 'payee');
    rows[0].status = 'failed';
    rows[0].retryable = true;
    rows[0].attemptCount = 0;
    const previousReference = rows[0].providerReference;

    await releaseEscrow('tx-1', { id: 'landlord-1', role: 'landlord' }, 'payee');

    expect(rows[0].status).toBe('submitted');
    expect(rows[0].attemptCount).toBe(1);
    expect(rows[0].providerReference).not.toBe(previousReference);
    expect(mocks.initiateTransfer).toHaveBeenCalledTimes(2);
  });

  it('accepts a success webhook once and ignores a repeated webhook', async () => {
    await releaseEscrow('tx-1', { id: 'landlord-1', role: 'landlord' }, 'payee');
    const row = rows[0];
    const payload = { transfer_code: 'TRF_1', amount: Number(row.amount), currency: 'NGN' };

    expect((await applyEscrowTransferStatus({
      providerReference: row.providerReference,
      providerStatus: 'success',
      data: payload,
    })).updated).toBe(true);
    expect((await applyEscrowTransferStatus({
      providerReference: row.providerReference,
      providerStatus: 'success',
      data: payload,
    })).updated).toBe(false);
    expect(row.status).toBe('success');
    expect(sourceStatus).toBe('released');
    expect(mocks.notificationCreate).toHaveBeenCalledTimes(1);
  });

  it('reconciles a provider reversal without treating it as a new payout', async () => {
    await releaseEscrow('tx-1', { id: 'landlord-1', role: 'landlord' }, 'payee');
    rows[0].status = 'success';
    rows[0].transferCode = 'TRF_1';
    mocks.fetchTransfer.mockResolvedValueOnce({
      status: true,
      message: 'Transfer reversed',
      data: { transfer_code: 'TRF_1', reference: rows[0].providerReference, status: 'reversed', amount: 90000, currency: 'NGN' },
    });

    const result = await reconcileEscrowTransfer(rows[0].id, true);

    expect(result?.status).toBe('reversed');
    expect(rows[0].retryable).toBe(true);
    expect(mocks.initiateTransfer).toHaveBeenCalledTimes(1);
  });

  it('retries a retryable reversal with a fresh provider reference', async () => {
    await releaseEscrow('tx-1', { id: 'landlord-1', role: 'landlord' }, 'payee');
    rows[0].status = 'reversed';
    rows[0].retryable = true;
    rows[0].attemptCount = 0;
    const previousReference = rows[0].providerReference;

    await releaseEscrow('tx-1', { id: 'landlord-1', role: 'landlord' }, 'payee');

    expect(rows[0].status).toBe('submitted');
    expect(rows[0].attemptCount).toBe(1);
    expect(rows[0].providerReference).not.toBe(previousReference);
    expect(mocks.initiateTransfer).toHaveBeenCalledTimes(2);
  });

  it('rejects provider amount mismatches without mutating the ledger', async () => {
    await releaseEscrow('tx-1', { id: 'landlord-1', role: 'landlord' }, 'payee');
    const row = rows[0];

    const result = await applyEscrowTransferStatus({
      providerReference: row.providerReference,
      providerStatus: 'success',
      data: { amount: 1, currency: 'NGN' },
    });

    expect(result).toEqual({ found: true, updated: false });
    expect(row.status).toBe('submitted');
    expect(sourceStatus).toBe('in_escrow');
  });
});
