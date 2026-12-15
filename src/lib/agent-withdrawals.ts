import { alertData } from '@/i18n/alert-data';
import crypto from 'crypto';
import {
  AgentWithdrawalStatus,
  Prisma,
  type AgentWithdrawal,
  type AgentWithdrawalEvent,
} from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getEffectivePlatformConfig } from '@/lib/platform-config-server';
import { paystack, PaystackApiError } from '@/lib/paystack';
import { previewSettlementAccount } from '@/lib/settlement';
import {
  calculateWithdrawalFee,
  type WithdrawalPolicy,
} from '@/lib/withdrawal-policy';

export { calculateWithdrawalFee };
export type { WithdrawalPolicy };

const ACTIVE_WITHDRAWAL_STATUSES: AgentWithdrawalStatus[] = [
  AgentWithdrawalStatus.reserved,
  AgentWithdrawalStatus.processing,
];

const FAILED_TRANSFER_STATUSES = new Set([
  'failed',
  'reversed',
  'abandoned',
  'blocked',
  'rejected',
]);

type WithdrawalWithEvents = AgentWithdrawal & {
  events?: AgentWithdrawalEvent[];
};

export type AgentWithdrawalRow = {
  id: string;
  reference: string;
  amount: number;
  fee: number;
  netAmount: number;
  currency: string;
  status: AgentWithdrawalStatus;
  bankName: string;
  accountLast4: string;
  transferCode: string | null;
  failureReason: string | null;
  retryable: boolean;
  createdAt: string;
  initiatedAt: string | null;
  settledAt: string | null;
  reversedAt: string | null;
  events?: Array<{
    id: string;
    eventType: string;
    status: string;
    createdAt: string;
  }>;
};

export type AgentPayoutAccount = {
  linked: boolean;
  verified: boolean;
  status: string;
  bankName: string | null;
  bankCode: string | null;
  accountName: string | null;
  accountNumberMasked: string | null;
  accountLast4: string | null;
  recipientReady: boolean;
  verifiedAt: string | null;
  paystackCustomerLinked: boolean;
  dedicatedAccountLinked: boolean;
};

export type AgentWithdrawalOverview = {
  walletId: string | null;
  currency: string;
  walletLocked: boolean;
  availableBalance: number;
  ledgerBalance: number;
  reservedBalance: number;
  totalEarned: number;
  totalWithdrawn: number;
  pendingWithdrawals: number;
  failedWithdrawals: number;
  successfulWithdrawalCount: number;
  pendingWithdrawalCount: number;
  failedWithdrawalCount: number;
  policy: WithdrawalPolicy;
  payoutAccount: AgentPayoutAccount;
};

export type WithdrawalListOptions = {
  page?: number;
  limit?: number;
  status?: AgentWithdrawalStatus | 'all' | 'pending';
  search?: string;
  startDate?: string;
  endDate?: string;
};

export type WithdrawalListResult = {
  rows: AgentWithdrawalRow[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

export class WithdrawalError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details?: unknown;

  constructor(code: string, message: string, status = 400, details?: unknown) {
    super(message);
    this.name = 'WithdrawalError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

function decimalToNumber(value: Prisma.Decimal | number | string | null | undefined): number {
  if (value === null || value === undefined) return 0;
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function koboValue(value: number): Prisma.Decimal {
  return new Prisma.Decimal(value).div(100);
}

function koboToNumber(value: Prisma.Decimal | number | string): number {
  return Math.round(decimalToNumber(value) * 100);
}

function maskAccountNumber(accountNumber?: string | null): string | null {
  const digits = (accountNumber || '').replace(/\D/g, '');
  if (!digits) return null;
  return `•••• ${digits.slice(-4)}`;
}

function accountLast4(accountNumber?: string | null): string | null {
  const digits = (accountNumber || '').replace(/\D/g, '');
  return digits ? digits.slice(-4) : null;
}

function safeReference(): string {
  return `agw_${Date.now()}_${crypto.randomBytes(8).toString('hex')}`;
}

function isDefinitivePaystackRejection(error: unknown): boolean {
  if (!(error instanceof PaystackApiError)) return false;
  return Boolean(error.status && error.status >= 400 && error.status < 500);
}

function describeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'The payout provider could not be reached.';
}

function eventKeyFor(eventType: string, data: Record<string, unknown>): string {
  const eventId = data.id ?? data.event_id;
  if (eventId !== undefined && eventId !== null) return `${eventType}:${String(eventId)}`;

  const transferCode = data.transfer_code ?? data.transferCode;
  const reference = data.reference ?? data.transfer_reference;
  const status = data.status;
  return [eventType, transferCode, reference, status].filter(Boolean).join(':');
}

function serializeWithdrawal(
  withdrawal: WithdrawalWithEvents,
  includeEvents = false,
): AgentWithdrawalRow {
  return {
    id: withdrawal.id,
    reference: withdrawal.reference,
    amount: decimalToNumber(withdrawal.amount),
    fee: decimalToNumber(withdrawal.fee),
    netAmount: decimalToNumber(withdrawal.netAmount),
    currency: withdrawal.currency,
    status: withdrawal.status,
    bankName: withdrawal.bankName,
    accountLast4: withdrawal.accountLast4,
    transferCode: withdrawal.paystackTransferCode,
    failureReason: withdrawal.failureReason,
    retryable: withdrawal.retryable,
    createdAt: withdrawal.createdAt.toISOString(),
    initiatedAt: withdrawal.initiatedAt?.toISOString() ?? null,
    settledAt: withdrawal.settledAt?.toISOString() ?? null,
    reversedAt: withdrawal.reversedAt?.toISOString() ?? null,
    ...(includeEvents
      ? {
          events: (withdrawal.events ?? []).map((event) => ({
            id: event.id,
            eventType: event.eventType,
            status: event.status,
            createdAt: event.createdAt.toISOString(),
          })),
        }
      : {}),
  };
}

export async function getWithdrawalPolicy(): Promise<WithdrawalPolicy> {
  const config = await getEffectivePlatformConfig();
  const policy = config.payouts.agentWithdrawal;
  return {
    minimumAmount: policy.minimumAmountKobo / 100,
    maximumAmount: policy.maximumAmountKobo / 100,
    feeRate: policy.feeRate,
    flatFee: policy.flatFeeKobo / 100,
    feeCap: policy.feeCapKobo / 100,
    currency: 'NGN',
  };
}

export async function getAgentPayoutAccount(userId: string): Promise<AgentPayoutAccount> {
  const account = await prisma.userPaystackAccount.findUnique({
    where: { userId },
    select: {
      status: true,
      bankName: true,
      accountNumber: true,
      accountName: true,
      recipientCode: true,
      payoutBankCode: true,
      payoutVerifiedAt: true,
      customerCode: true,
      dedicatedAccountId: true,
    },
  });

  if (!account) {
    return {
      linked: false,
      verified: false,
      status: 'missing',
      bankName: null,
      bankCode: null,
      accountName: null,
      accountNumberMasked: null,
      accountLast4: null,
      recipientReady: false,
      verifiedAt: null,
      paystackCustomerLinked: false,
      dedicatedAccountLinked: false,
    };
  }

  const verified =
    account.status === 'active' &&
    Boolean(
      account.accountNumber &&
        account.accountName &&
        account.recipientCode,
    );
  const hasVerifiedPayoutMetadata = Boolean(
    account.recipientCode ||
      account.payoutVerifiedAt ||
      account.payoutBankCode,
  );

  return {
    linked: hasVerifiedPayoutMetadata,
    verified,
    status: account.status,
    bankName: hasVerifiedPayoutMetadata ? account.bankName : null,
    bankCode: hasVerifiedPayoutMetadata ? account.payoutBankCode : null,
    accountName: hasVerifiedPayoutMetadata ? account.accountName : null,
    accountNumberMasked: hasVerifiedPayoutMetadata
      ? maskAccountNumber(account.accountNumber)
      : null,
    accountLast4: hasVerifiedPayoutMetadata
      ? accountLast4(account.accountNumber)
      : null,
    recipientReady: Boolean(account.recipientCode),
    verifiedAt: account.payoutVerifiedAt?.toISOString() ?? null,
    paystackCustomerLinked: Boolean(account.customerCode),
    dedicatedAccountLinked: Boolean(account.dedicatedAccountId),
  };
}

export async function getAgentWithdrawalOverview(
  userId: string,
): Promise<AgentWithdrawalOverview> {
  const [wallet, grouped, earned, policy, payoutAccount] = await Promise.all([
    prisma.wallet.findUnique({ where: { userId } }),
    prisma.agentWithdrawal.groupBy({
      by: ['status'],
      where: { userId },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.walletTransaction.aggregate({
      where: {
        userId,
        status: 'success',
        type: { in: ['deposit', 'escrow_credit', 'adjustment'] },
      },
      _sum: { amount: true },
    }),
    getWithdrawalPolicy(),
    getAgentPayoutAccount(userId),
  ]);

  const stats = new Map(grouped.map((row) => [row.status, row]));
  const sumFor = (statuses: AgentWithdrawalStatus[]) =>
    statuses.reduce(
      (total, status) => total + decimalToNumber(stats.get(status)?._sum.amount),
      0,
    );
  const countFor = (statuses: AgentWithdrawalStatus[]) =>
    statuses.reduce(
      (total, status) => total + (stats.get(status)?._count._all ?? 0),
      0,
    );

  const ledgerBalance = decimalToNumber(wallet?.balance);
  const reservedBalance = decimalToNumber(wallet?.reservedBalance);

  return {
    walletId: wallet?.id ?? null,
    currency: wallet?.currency ?? 'NGN',
    walletLocked: wallet?.isLocked ?? false,
    availableBalance: Math.max(0, ledgerBalance - reservedBalance),
    ledgerBalance,
    reservedBalance,
    totalEarned: decimalToNumber(earned._sum.amount),
    totalWithdrawn: sumFor([AgentWithdrawalStatus.success]),
    pendingWithdrawals: sumFor(ACTIVE_WITHDRAWAL_STATUSES),
    failedWithdrawals: sumFor([AgentWithdrawalStatus.failed]),
    successfulWithdrawalCount: countFor([AgentWithdrawalStatus.success]),
    pendingWithdrawalCount: countFor(ACTIVE_WITHDRAWAL_STATUSES),
    failedWithdrawalCount: countFor([AgentWithdrawalStatus.failed]),
    policy,
    payoutAccount,
  };
}

function parseDateBoundary(value: string | undefined, endOfDay = false): Date | undefined {
  if (!value) return undefined;
  const date = new Date(`${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export async function listAgentWithdrawals(
  userId: string,
  options: WithdrawalListOptions = {},
): Promise<WithdrawalListResult> {
  const page = Math.max(1, Math.floor(options.page ?? 1));
  const limit = Math.min(50, Math.max(1, Math.floor(options.limit ?? 20)));
  const search = (options.search ?? '').trim();
  const startDate = parseDateBoundary(options.startDate);
  const endDate = parseDateBoundary(options.endDate, true);

  const statuses =
    options.status === 'pending'
      ? ACTIVE_WITHDRAWAL_STATUSES
      : options.status && options.status !== 'all'
        ? [options.status]
        : undefined;

  const where: Prisma.AgentWithdrawalWhereInput = {
    userId,
    ...(statuses ? { status: { in: statuses } } : {}),
    ...(startDate || endDate
      ? {
          createdAt: {
            ...(startDate ? { gte: startDate } : {}),
            ...(endDate ? { lte: endDate } : {}),
          },
        }
      : {}),
    ...(search
      ? {
          OR: [
            { reference: { contains: search, mode: 'insensitive' } },
            {
              paystackTransferCode: {
                contains: search,
                mode: 'insensitive',
              },
            },
            { bankName: { contains: search, mode: 'insensitive' } },
            { accountLast4: { contains: search } },
          ],
        }
      : {}),
  };

  const [rows, total] = await prisma.$transaction([
    prisma.agentWithdrawal.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.agentWithdrawal.count({ where }),
  ]);

  return {
    rows: rows.map((row) => serializeWithdrawal(row)),
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

export async function getAgentWithdrawal(
  userId: string,
  id: string,
): Promise<AgentWithdrawalRow | null> {
  const withdrawal = await prisma.agentWithdrawal.findFirst({
    where: { id, userId },
    include: { events: { orderBy: { createdAt: 'desc' } } },
  });
  return withdrawal ? serializeWithdrawal(withdrawal, true) : null;
}

export async function ensureAgentPayoutRecipient(userId: string): Promise<{
  recipientCode: string;
  bankName: string;
  bankCode: string | null;
  accountLast4: string;
}> {
  const account = await prisma.userPaystackAccount.findUnique({
    where: { userId },
  });

  if (!account?.accountNumber || !account.accountName) {
    throw new WithdrawalError(
      'PAYOUT_ACCOUNT_MISSING',
      'Add and verify a payout bank account before withdrawing.',
      409,
    );
  }

  if (account.recipientCode) {
    return {
      recipientCode: account.recipientCode,
      bankName: account.bankName || 'Verified bank account',
      bankCode: account.payoutBankCode,
      accountLast4: accountLast4(account.accountNumber) || '****',
    };
  }

  let bankCode = account.payoutBankCode;
  let bankName = account.bankName;
  if (!bankCode) {
    const preview = await previewSettlementAccount(
      userId,
      {
        accountNumber: account.accountNumber,
        bankCode: account.payoutBankCode,
        bankName: account.bankName,
      },
      { requireNameMatch: true },
    );
    if (preview.state !== 'verified') {
      throw new WithdrawalError(
        'PAYOUT_ACCOUNT_UNVERIFIED',
        preview.message ||
          'Verify a payout bank account that belongs to you before withdrawing.',
        409,
      );
    }
    bankCode = preview.bankCode;
    bankName = preview.bankName;
  }

  const recipient = await paystack.createTransferRecipient({
    name: account.accountName,
    account_number: account.accountNumber,
    bank_code: bankCode,
    type: 'nuban',
    currency: account.currency || 'NGN',
  });

  if (!recipient.status || !recipient.data?.recipient_code) {
    throw new WithdrawalError(
      'RECIPIENT_CREATION_FAILED',
      recipient.message || 'Paystack could not prepare this payout account.',
      502,
    );
  }

  await prisma.userPaystackAccount.update({
    where: { userId },
    data: {
      recipientCode: recipient.data.recipient_code,
      payoutBankCode: bankCode,
      payoutVerifiedAt: new Date(),
      bankName: bankName || recipient.data.details?.bank_name,
      accountName:
        recipient.data.details?.account_name || account.accountName,
    },
  });

  return {
    recipientCode: recipient.data.recipient_code,
    bankName: bankName || 'Verified bank account',
    bankCode,
    accountLast4: accountLast4(account.accountNumber) || '****',
  };
}

export async function updateAgentPayoutAccount(
  userId: string,
  input: { accountNumber: string; bankCode: string },
): Promise<AgentPayoutAccount> {
  const accountNumber = input.accountNumber.replace(/\D/g, '');
  if (!/^\d{10}$/.test(accountNumber)) {
    throw new WithdrawalError(
      'INVALID_ACCOUNT_NUMBER',
      'Enter a valid 10-digit account number.',
    );
  }

  const current = await prisma.userPaystackAccount.findUnique({
    where: { userId },
  });

  if (
    current?.recipientCode &&
    current.accountNumber === accountNumber &&
    current.payoutBankCode === input.bankCode
  ) {
    return getAgentPayoutAccount(userId);
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true },
  });
  if (!user) {
    throw new WithdrawalError('USER_NOT_FOUND', 'User not found.', 404);
  }

  const preview = await previewSettlementAccount(
    userId,
    { accountNumber, bankCode: input.bankCode },
    { requireNameMatch: true },
  );

  if (preview.state !== 'verified') {
    throw new WithdrawalError(
      'PAYOUT_ACCOUNT_UNVERIFIED',
      preview.message || 'That account could not be verified for this agent.',
      preview.state === 'no_identity' ? 409 : 422,
      preview,
    );
  }

  const recipient = await paystack.createTransferRecipient({
    name: preview.resolvedName || current?.accountName || 'Agent',
    account_number: accountNumber,
    bank_code: preview.bankCode,
    type: 'nuban',
    currency: current?.currency || 'NGN',
  });

  if (!recipient.status || !recipient.data?.recipient_code) {
    throw new WithdrawalError(
      'RECIPIENT_CREATION_FAILED',
      recipient.message || 'Paystack could not prepare this payout account.',
      502,
    );
  }

  await prisma.userPaystackAccount.upsert({
    where: { userId },
    update: {
      accountNumber,
      accountName: preview.resolvedName || recipient.data.details.account_name,
      bankName: preview.bankName,
      payoutBankCode: preview.bankCode,
      recipientCode: recipient.data.recipient_code,
      payoutVerifiedAt: new Date(),
      status: 'active',
    },
    create: {
      userId,
      email: user.email,
      accountNumber,
      accountName: preview.resolvedName || recipient.data.details.account_name,
      bankName: preview.bankName,
      payoutBankCode: preview.bankCode,
      recipientCode: recipient.data.recipient_code,
      payoutVerifiedAt: new Date(),
      status: 'active',
      currency: 'NGN',
    },
  });

  return getAgentPayoutAccount(userId);
}

type ReserveRow = {
  id: string;
  balance: Prisma.Decimal;
  reservedBalance: Prisma.Decimal;
};

async function appendEvent(
  tx: Prisma.TransactionClient,
  withdrawalId: string,
  eventType: string,
  status: string,
  eventKey: string,
  data?: Record<string, unknown>,
) {
  const existing = await tx.agentWithdrawalEvent.findUnique({
    where: {
      withdrawalId_eventKey: {
        withdrawalId,
        eventKey,
      },
    },
  });
  if (existing) return false;

  await tx.agentWithdrawalEvent.create({
    data: {
      withdrawalId,
      eventKey,
      eventType,
      providerEventId:
        data?.id !== undefined && data?.id !== null ? String(data.id) : null,
      status,
      payload: data as Prisma.InputJsonValue | undefined,
    },
  });
  return true;
}

export async function createAgentWithdrawal(params: {
  userId: string;
  amount: number;
  idempotencyKey: string;
}): Promise<{ withdrawal: AgentWithdrawalRow; duplicate: boolean }> {
  const existing = await prisma.agentWithdrawal.findUnique({
    where: {
      userId_idempotencyKey: {
        userId: params.userId,
        idempotencyKey: params.idempotencyKey,
      },
    },
  });
  if (existing) {
    return { withdrawal: serializeWithdrawal(existing), duplicate: true };
  }

  const amountKobo = Math.round(params.amount * 100);
  const policy = await getWithdrawalPolicy();
  if (!Number.isFinite(params.amount) || amountKobo <= 0) {
    throw new WithdrawalError('INVALID_AMOUNT', 'Enter a valid withdrawal amount.');
  }
  if (amountKobo < Math.round(policy.minimumAmount * 100)) {
    throw new WithdrawalError(
      'BELOW_MINIMUM',
      `The minimum withdrawal is ₦${policy.minimumAmount.toLocaleString('en-NG')}.`,
    );
  }
  if (amountKobo > Math.round(policy.maximumAmount * 100)) {
    throw new WithdrawalError(
      'ABOVE_MAXIMUM',
      `The maximum single withdrawal is ₦${policy.maximumAmount.toLocaleString('en-NG')}.`,
      422,
    );
  }

  const fee = calculateWithdrawalFee(params.amount, policy);
  if (fee.netKobo < 1) {
    throw new WithdrawalError(
      'INVALID_NET_AMOUNT',
      'The withdrawal fee leaves no payable amount.',
      422,
    );
  }

  if (!paystack.isConfigured()) {
    throw new WithdrawalError(
      'PAYSTACK_NOT_CONFIGURED',
      'Paystack is not configured for this environment, so no funds were reserved.',
      503,
    );
  }

  const payout = await ensureAgentPayoutRecipient(params.userId);
  const wallet = await prisma.wallet.findUnique({
    where: { userId: params.userId },
    select: { id: true },
  });
  if (!wallet) {
    throw new WithdrawalError(
      'WALLET_NOT_FOUND',
      'No commission ledger is linked to this account.',
      404,
    );
  }

  const reference = safeReference();
  let withdrawal: AgentWithdrawal;

  try {
    withdrawal = await prisma.$transaction(async (tx) => {
      const reserved = await tx.$queryRaw<ReserveRow[]>`
        UPDATE "wallets"
        SET
          "reserved_balance" = "reserved_balance" + ${koboValue(fee.amountKobo)},
          "lock_version" = "lock_version" + 1,
          "updated_at" = NOW()
        WHERE
          "id" = ${wallet.id}
          AND "user_id" = ${params.userId}
          AND "is_locked" = false
          AND ("balance" - "reserved_balance") >= ${koboValue(fee.amountKobo)}
        RETURNING
          "id",
          "balance",
          "reserved_balance" AS "reservedBalance"
      `;

      if (reserved.length === 0) {
        throw new WithdrawalError(
          'INSUFFICIENT_AVAILABLE_BALANCE',
          'Your available balance is lower than this withdrawal. Reduce the amount and try again.',
          409,
        );
      }

      const created = await tx.agentWithdrawal.create({
        data: {
          userId: params.userId,
          walletId: wallet.id,
          idempotencyKey: params.idempotencyKey,
          reference,
          amount: koboValue(fee.amountKobo),
          fee: koboValue(fee.feeKobo),
          netAmount: koboValue(fee.netKobo),
          currency: 'NGN',
          status: AgentWithdrawalStatus.reserved,
          recipientCode: payout.recipientCode,
          bankName: payout.bankName,
          bankCode: payout.bankCode,
          accountLast4: payout.accountLast4,
        },
      });

      await appendEvent(
        tx,
        created.id,
        'withdrawal.reserved',
        'reserved',
        'reserved',
        {
          amountKobo: fee.amountKobo,
          feeKobo: fee.feeKobo,
          netAmountKobo: fee.netKobo,
        },
      );
      return created;
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      const duplicate = await prisma.agentWithdrawal.findUnique({
        where: {
          userId_idempotencyKey: {
            userId: params.userId,
            idempotencyKey: params.idempotencyKey,
          },
        },
      });
      if (duplicate) {
        return { withdrawal: serializeWithdrawal(duplicate), duplicate: true };
      }
    }
    throw error;
  }

  const initiated = await initiateReservedWithdrawal(withdrawal.id);
  return { withdrawal: initiated, duplicate: false };
}

export async function initiateReservedWithdrawal(
  withdrawalId: string,
): Promise<AgentWithdrawalRow> {
  const withdrawal = await prisma.agentWithdrawal.findUnique({
    where: { id: withdrawalId },
  });
  if (!withdrawal) {
    throw new WithdrawalError('WITHDRAWAL_NOT_FOUND', 'Withdrawal not found.', 404);
  }

  if (
    withdrawal.status === AgentWithdrawalStatus.success ||
    withdrawal.status === AgentWithdrawalStatus.reversed ||
    withdrawal.status === AgentWithdrawalStatus.failed
  ) {
    return serializeWithdrawal(withdrawal);
  }

  if (withdrawal.initiatedAt) {
    return reconcileAgentWithdrawal(withdrawal.id);
  }

  try {
    const transfer = await paystack.initiateTransfer({
      source: 'balance',
      amount: koboToNumber(withdrawal.netAmount),
      recipient: withdrawal.recipientCode,
      reference: withdrawal.reference,
      reason: `PropatiBox agent withdrawal ${withdrawal.reference}`,
    });

    const providerStatus = String(transfer.data?.status || 'pending');
    const transferCode = transfer.data?.transfer_code || null;
    const providerData = transfer.data as unknown as Record<string, unknown>;

    if (!transfer.status || !transfer.data) {
      await markWithdrawalFailed(
        withdrawal.id,
        transfer.message || 'Paystack rejected the transfer request.',
        false,
        'transfer.request.rejected',
        providerData,
      );
      return getRequiredWithdrawal(withdrawal.id);
    }

    if (providerStatus === 'reversed') {
      await applyProviderTransferStatus({
        withdrawalId: withdrawal.id,
        providerStatus,
        transferCode,
        eventType: 'transfer.reversed',
        data: providerData,
      });
      return getRequiredWithdrawal(withdrawal.id);
    }

    if (FAILED_TRANSFER_STATUSES.has(providerStatus)) {
      await markWithdrawalFailed(
        withdrawal.id,
        `Paystack reported the transfer as ${providerStatus}.`,
        FAILED_TRANSFER_STATUSES.has(providerStatus) &&
          !['failed', 'abandoned', 'blocked', 'rejected'].includes(providerStatus)
          ? false
          : true,
        'transfer.request.failed',
        providerData,
      );
      return getRequiredWithdrawal(withdrawal.id);
    }

    await prisma.$transaction(async (tx) => {
      const changed = await tx.agentWithdrawal.updateMany({
        where: {
          id: withdrawal.id,
          status: {
            in: [
              AgentWithdrawalStatus.reserved,
              AgentWithdrawalStatus.processing,
            ],
          },
        },
        data: {
          status: AgentWithdrawalStatus.processing,
          paystackTransferCode: transferCode,
          paystackStatus: providerStatus,
          initiatedAt: new Date(),
          retryable: false,
          failureReason: null,
          providerResponse: providerData as Prisma.InputJsonValue,
        },
      });

      if (changed.count > 0) {
        await appendEvent(
          tx,
          withdrawal.id,
          'transfer.initiated',
          providerStatus,
          eventKeyFor('transfer.initiated', providerData),
          providerData,
        );
      }
    });

    return getRequiredWithdrawal(withdrawal.id);
  } catch (error) {
    if (isDefinitivePaystackRejection(error)) {
      await markWithdrawalFailed(
        withdrawal.id,
        describeError(error),
        false,
        'transfer.request.rejected',
        {
          providerMessage: describeError(error),
        },
      );
      return getRequiredWithdrawal(withdrawal.id);
    }

    await prisma.$transaction(async (tx) => {
      await tx.agentWithdrawal.updateMany({
        where: {
          id: withdrawal.id,
          status: {
            in: [
              AgentWithdrawalStatus.reserved,
              AgentWithdrawalStatus.processing,
            ],
          },
        },
        data: {
          status: AgentWithdrawalStatus.processing,
          retryable: true,
          failureReason:
            'We could not confirm the submission with Paystack. The reserved funds remain protected while the transfer is reconciled.',
        },
      });
      await appendEvent(
        tx,
        withdrawal.id,
        'transfer.submission_unknown',
        'processing',
        'submission_unknown',
        { message: describeError(error) },
      );
    });
    return getRequiredWithdrawal(withdrawal.id);
  }
}

async function getRequiredWithdrawal(id: string): Promise<AgentWithdrawalRow> {
  const withdrawal = await prisma.agentWithdrawal.findUnique({ where: { id } });
  if (!withdrawal) {
    throw new WithdrawalError('WITHDRAWAL_NOT_FOUND', 'Withdrawal not found.', 404);
  }
  return serializeWithdrawal(withdrawal);
}

async function markWithdrawalFailed(
  withdrawalId: string,
  reason: string,
  retryable: boolean,
  eventKey: string,
  data?: Record<string, unknown>,
) {
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT "id"
      FROM "agent_withdrawals"
      WHERE "id" = ${withdrawalId}
      FOR UPDATE
    `;
    const withdrawal = await tx.agentWithdrawal.findUnique({
      where: { id: withdrawalId },
    });
    if (!withdrawal) return;

    const eventAdded = await appendEvent(
      tx,
      withdrawalId,
      eventKey.startsWith('transfer.request')
        ? 'transfer.request_failed'
        : 'withdrawal.failed',
      'failed',
      eventKey,
      data,
    );
    if (!eventAdded && withdrawal.status !== AgentWithdrawalStatus.failed) return;

    const changed = await tx.agentWithdrawal.updateMany({
      where: {
        id: withdrawalId,
        status: {
          in: [
            AgentWithdrawalStatus.reserved,
            AgentWithdrawalStatus.processing,
          ],
        },
      },
      data: {
        status: AgentWithdrawalStatus.failed,
        failureReason: reason,
        retryable,
        paystackStatus: 'failed',
        providerResponse: data as Prisma.InputJsonValue | undefined,
      },
    });

    if (changed.count > 0) {
      const released = await tx.$queryRaw<Array<{ id: string }>>`
        UPDATE "wallets"
        SET
          "reserved_balance" = "reserved_balance" - ${withdrawal.amount},
          "lock_version" = "lock_version" + 1,
          "updated_at" = NOW()
        WHERE
          "id" = ${withdrawal.walletId}
          AND "reserved_balance" >= ${withdrawal.amount}
        RETURNING "id"
      `;
      if (released.length === 0) {
        throw new Error('Withdrawal reservation could not be released.');
      }
    }

    if (changed.count > 0) {
      await tx.notification.create({
        data: {
          userId: withdrawal.userId,
          type: 'payment',
          title: 'Withdrawal failed',
          body: `Your withdrawal ${withdrawal.reference} could not be completed. ${reason}`,
          data: { alert: alertData('withdrawalFailed', { reference: withdrawal.reference, reason }), withdrawalId: withdrawalId, reference: withdrawal.reference },
        },
      });
    }
  });
}

function normalizedProviderStatus(status: string): AgentWithdrawalStatus | null {
  if (status === 'success') return AgentWithdrawalStatus.success;
  if (status === 'reversed') return AgentWithdrawalStatus.reversed;
  if (FAILED_TRANSFER_STATUSES.has(status)) return AgentWithdrawalStatus.failed;
  return null;
}

export async function applyProviderTransferStatus(params: {
  withdrawalId?: string;
  reference?: string;
  providerStatus: string;
  transferCode?: string | null;
  eventType: string;
  data: Record<string, unknown>;
  providerEventId?: string | null;
}) {
  if (!params.withdrawalId && !params.reference) {
    return { found: false, updated: false };
  }

  const withdrawal = await prisma.agentWithdrawal.findFirst({
    where: params.withdrawalId
      ? { id: params.withdrawalId }
      : { reference: params.reference },
  });
  if (!withdrawal) {
    return { found: false, updated: false };
  }

  const expectedKobo = koboToNumber(withdrawal.netAmount);
  const eventAmountKobo = Number(params.data.amount);
  if (
    Number.isFinite(eventAmountKobo) &&
    eventAmountKobo > 0 &&
    eventAmountKobo !== expectedKobo
  ) {
    console.error('[agent-withdrawals] Transfer amount mismatch', {
      reference: withdrawal.reference,
      expectedKobo,
      eventAmountKobo,
    });
    return { found: true, updated: false };
  }

  const target = normalizedProviderStatus(params.providerStatus);
  if (!target) {
    await prisma.$transaction(async (tx) => {
      await appendEvent(
        tx,
        withdrawal.id,
        params.eventType,
        params.providerStatus,
        eventKeyFor(params.eventType, params.data),
        params.data,
      );
    });
    return { found: true, updated: false };
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT "id"
      FROM "agent_withdrawals"
      WHERE "id" = ${withdrawal.id}
      FOR UPDATE
    `;
    const current = await tx.agentWithdrawal.findUnique({
      where: { id: withdrawal.id },
    });
    if (!current) return false;

    const eventAdded = await appendEvent(
      tx,
      withdrawal.id,
      params.eventType,
      params.providerStatus,
      eventKeyFor(params.eventType, params.data),
      params.data,
    );
    if (!eventAdded) return false;

    if (target === AgentWithdrawalStatus.success) {
      const changed = await tx.agentWithdrawal.updateMany({
        where: {
          id: withdrawal.id,
          status: {
            in: [
              AgentWithdrawalStatus.reserved,
              AgentWithdrawalStatus.processing,
            ],
          },
        },
        data: {
          status: AgentWithdrawalStatus.success,
          paystackStatus: 'success',
          paystackTransferCode:
            params.transferCode || withdrawal.paystackTransferCode,
          settledAt: new Date(),
          failureReason: null,
          retryable: false,
          providerResponse: params.data as Prisma.InputJsonValue,
        },
      });

      if (changed.count === 0) return false;

      const walletRows = await tx.$queryRaw<
        Array<{ balance: Prisma.Decimal; reservedBalance: Prisma.Decimal }>
      >`
        UPDATE "wallets"
        SET
          "balance" = "balance" - ${withdrawal.amount},
          "reserved_balance" = "reserved_balance" - ${withdrawal.amount},
          "lock_version" = "lock_version" + 1,
          "updated_at" = NOW()
        WHERE
          "id" = ${withdrawal.walletId}
          AND "reserved_balance" >= ${withdrawal.amount}
          AND "balance" >= ${withdrawal.amount}
        RETURNING
          "balance" AS "balance",
          "reserved_balance" AS "reservedBalance"
      `;

      if (walletRows.length === 0) {
        throw new Error('Withdrawal wallet reservation is inconsistent.');
      }

      const closing = walletRows[0].balance;
      const opening = new Prisma.Decimal(closing).add(withdrawal.amount);

      await tx.walletTransaction.create({
        data: {
          walletId: withdrawal.walletId,
          userId: withdrawal.userId,
          reference: withdrawal.reference,
          type: 'withdrawal',
          status: 'success',
          amount: withdrawal.amount,
          currency: withdrawal.currency,
          fee: withdrawal.fee,
          channel: 'paystack',
          providerRef:
            params.transferCode ||
            withdrawal.paystackTransferCode ||
            withdrawal.reference,
          description: `Agent withdrawal to ${withdrawal.bankName} •••• ${withdrawal.accountLast4}`,
          openingBalance: opening,
          closingBalance: closing,
          meta: {
            flow: 'agent_withdrawal',
            withdrawalId: withdrawal.id,
            netAmount: decimalToNumber(withdrawal.netAmount),
            transferCode:
              params.transferCode || withdrawal.paystackTransferCode,
          },
        },
      });

      await tx.notification.create({
        data: {
          userId: withdrawal.userId,
          type: 'payment',
          title: 'Withdrawal completed',
          body: `Your withdrawal of ₦${decimalToNumber(withdrawal.amount).toLocaleString('en-NG', { minimumFractionDigits: 2 })} has been confirmed by Paystack.`,
          data: {
            alert: alertData('withdrawn', { amount: decimalToNumber(withdrawal.amount) }),
            withdrawalId: withdrawal.id,
            reference: withdrawal.reference,
          },
        },
      });
      return true;
    }

    if (target === AgentWithdrawalStatus.failed) {
      const changed = await tx.agentWithdrawal.updateMany({
        where: {
          id: withdrawal.id,
          status: {
            in: [
              AgentWithdrawalStatus.reserved,
              AgentWithdrawalStatus.processing,
            ],
          },
        },
        data: {
          status: AgentWithdrawalStatus.failed,
          paystackStatus: params.providerStatus,
          failureReason:
            String(params.data.gateway_response || params.data.reason || '') ||
            `Paystack reported the transfer as ${params.providerStatus}.`,
          retryable: false,
          providerResponse: params.data as Prisma.InputJsonValue,
        },
      });
      if (changed.count === 0) return false;

      const released = await tx.$queryRaw<Array<{ id: string }>>`
        UPDATE "wallets"
        SET
          "reserved_balance" = "reserved_balance" - ${withdrawal.amount},
          "lock_version" = "lock_version" + 1,
          "updated_at" = NOW()
        WHERE
          "id" = ${withdrawal.walletId}
          AND "reserved_balance" >= ${withdrawal.amount}
        RETURNING "id"
      `;
      if (released.length === 0) {
        throw new Error('Withdrawal reservation could not be released.');
      }

      await tx.notification.create({
        data: {
          userId: withdrawal.userId,
          type: 'payment',
          title: 'Withdrawal failed',
          body: `Withdrawal ${withdrawal.reference} failed. The reserved amount is available again.`,
          data: {
            alert: alertData('restored', { reference: withdrawal.reference }),
            withdrawalId: withdrawal.id,
            reference: withdrawal.reference,
          },
        },
      });
      return true;
    }

    if (target === AgentWithdrawalStatus.reversed) {
      const changed = await tx.agentWithdrawal.updateMany({
        where: {
          id: withdrawal.id,
          status: {
            in: [
              AgentWithdrawalStatus.reserved,
              AgentWithdrawalStatus.processing,
              AgentWithdrawalStatus.success,
            ],
          },
        },
        data: {
          status: AgentWithdrawalStatus.reversed,
          paystackStatus: 'reversed',
          reversedAt: new Date(),
          failureReason:
            String(params.data.gateway_response || params.data.reason || '') ||
            'Paystack reversed the transfer because the destination bank could not receive it.',
          retryable: true,
          providerResponse: params.data as Prisma.InputJsonValue,
        },
      });
      if (changed.count === 0) return false;

      if (current.status === AgentWithdrawalStatus.success) {
        const walletRows = await tx.$queryRaw<
          Array<{ balance: Prisma.Decimal }>
        >`
          UPDATE "wallets"
          SET
            "balance" = "balance" + ${withdrawal.amount},
            "lock_version" = "lock_version" + 1,
            "updated_at" = NOW()
          WHERE "id" = ${withdrawal.walletId}
          RETURNING "balance" AS "balance"
        `;
        const closing = walletRows[0]?.balance;
        if (!closing) throw new Error('Wallet not found during reversal.');
        const opening = new Prisma.Decimal(closing).sub(withdrawal.amount);

        await tx.walletTransaction.create({
          data: {
            walletId: withdrawal.walletId,
            userId: withdrawal.userId,
            reference: `${withdrawal.reference}_reversal`,
            type: 'refund',
            status: 'success',
            amount: withdrawal.amount,
            currency: withdrawal.currency,
            fee: new Prisma.Decimal(0),
            channel: 'paystack',
            providerRef:
              params.transferCode || withdrawal.paystackTransferCode,
            description: `Reversal of withdrawal ${withdrawal.reference}`,
            openingBalance: opening,
            closingBalance: closing,
            meta: {
              flow: 'agent_withdrawal_reversal',
              withdrawalId: withdrawal.id,
            },
          },
        });
      } else {
        const released = await tx.$queryRaw<Array<{ id: string }>>`
          UPDATE "wallets"
          SET
            "reserved_balance" = "reserved_balance" - ${withdrawal.amount},
            "lock_version" = "lock_version" + 1,
            "updated_at" = NOW()
          WHERE
            "id" = ${withdrawal.walletId}
            AND "reserved_balance" >= ${withdrawal.amount}
          RETURNING "id"
        `;
        if (released.length === 0) {
          throw new Error('Withdrawal reservation could not be released.');
        }
      }

      await tx.notification.create({
        data: {
          userId: withdrawal.userId,
          type: 'payment',
          title: 'Withdrawal reversed',
          body: `Withdrawal ${withdrawal.reference} was reversed by the bank. The amount has been restored to your available balance.`,
          data: {
            alert: alertData('reversed', { reference: withdrawal.reference }),
            withdrawalId: withdrawal.id,
            reference: withdrawal.reference,
          },
        },
      });
      return true;
    }

    return false;
  });

  return { found: true, updated };
}

export async function reconcileAgentWithdrawal(
  withdrawalId: string,
  options: { force?: boolean } = {},
): Promise<AgentWithdrawalRow> {
  const withdrawal = await prisma.agentWithdrawal.findUnique({
    where: { id: withdrawalId },
  });
  if (!withdrawal) {
    throw new WithdrawalError('WITHDRAWAL_NOT_FOUND', 'Withdrawal not found.', 404);
  }

  if (
    !options.force &&
    (withdrawal.status === AgentWithdrawalStatus.success ||
      withdrawal.status === AgentWithdrawalStatus.reversed)
  ) {
    return serializeWithdrawal(withdrawal);
  }

  try {
    const verified = await paystack.fetchTransfer(withdrawal.reference);
    const data = verified.data as unknown as Record<string, unknown>;
    await applyProviderTransferStatus({
      withdrawalId: withdrawal.id,
      providerStatus: String(verified.data?.status || 'pending'),
      transferCode: verified.data?.transfer_code,
      eventType: 'transfer.verify',
      data,
    });
  } catch (error) {
    if (
      error instanceof PaystackApiError &&
      error.status === 404 &&
      !withdrawal.initiatedAt &&
      Date.now() - withdrawal.createdAt.getTime() > 15 * 60 * 1000
    ) {
      await markWithdrawalFailed(
        withdrawal.id,
        'Paystack did not create a transfer for this reference.',
        true,
        'transfer.not_found',
      );
    } else {
      await prisma.agentWithdrawal.updateMany({
        where: {
          id: withdrawal.id,
          status: {
            in: [
              AgentWithdrawalStatus.reserved,
              AgentWithdrawalStatus.processing,
            ],
          },
        },
        data: {
          retryable: true,
          failureReason:
            'Status confirmation is temporarily unavailable. Reserved funds remain protected.',
        },
      });
    }
  }

  return getRequiredWithdrawal(withdrawal.id);
}

export async function reconcilePendingAgentWithdrawals(limit = 25) {
  const staleBefore = new Date(Date.now() - 2 * 60 * 1000);
  const rows = await prisma.agentWithdrawal.findMany({
    where: {
      status: {
        in: [
          AgentWithdrawalStatus.reserved,
          AgentWithdrawalStatus.processing,
        ],
      },
      updatedAt: { lte: staleBefore },
    },
    orderBy: { updatedAt: 'asc' },
    take: limit,
    select: { id: true },
  });

  const results: Array<{ id: string; status: string; error?: string }> = [];
  for (const row of rows) {
    try {
      const reconciled = await reconcileAgentWithdrawal(row.id);
      results.push({ id: row.id, status: reconciled.status });
    } catch (error) {
      results.push({
        id: row.id,
        status: 'unknown',
        error: error instanceof Error ? error.message : 'Reconciliation failed.',
      });
    }
  }
  return results;
}

/**
 * Re-check recently settled transfers so a missed reversal webhook is still
 * corrected by the provider's authoritative state.
 */
export async function reconcileRecentAgentWithdrawals(limit = 25) {
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const rows = await prisma.agentWithdrawal.findMany({
    where: {
      status: AgentWithdrawalStatus.success,
      settledAt: { gte: since },
    },
    orderBy: { settledAt: 'asc' },
    take: limit,
    select: { id: true },
  });

  const results: Array<{ id: string; status: string; error?: string }> = [];
  for (const row of rows) {
    try {
      const reconciled = await reconcileAgentWithdrawal(row.id, { force: true });
      results.push({ id: row.id, status: reconciled.status });
    } catch (error) {
      results.push({
        id: row.id,
        status: 'unknown',
        error: error instanceof Error ? error.message : 'Reconciliation failed.',
      });
    }
  }
  return results;
}

export async function retryAgentWithdrawal(
  userId: string,
  withdrawalId: string,
): Promise<AgentWithdrawalRow> {
  const withdrawal = await prisma.agentWithdrawal.findFirst({
    where: { id: withdrawalId, userId },
  });
  if (!withdrawal) {
    throw new WithdrawalError('WITHDRAWAL_NOT_FOUND', 'Withdrawal not found.', 404);
  }
  if (!ACTIVE_WITHDRAWAL_STATUSES.includes(withdrawal.status)) {
    throw new WithdrawalError(
      'WITHDRAWAL_NOT_RETRYABLE',
      'Only a processing withdrawal can be checked or retried.',
      409,
    );
  }

  const reconciled = await reconcileAgentWithdrawal(withdrawal.id);
  if (reconciled.status !== AgentWithdrawalStatus.processing) {
    return reconciled;
  }

  const fresh = await prisma.agentWithdrawal.findUnique({
    where: { id: withdrawal.id },
  });
  if (!fresh) {
    throw new WithdrawalError('WITHDRAWAL_NOT_FOUND', 'Withdrawal not found.', 404);
  }
  if (!fresh.initiatedAt) {
    await prisma.agentWithdrawal.update({
      where: { id: fresh.id },
      data: {
        status: AgentWithdrawalStatus.reserved,
        retryable: false,
        failureReason: null,
      },
    });
    return initiateReservedWithdrawal(fresh.id);
  }

  return reconciled;
}
