import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { currentMonth } from '@/lib/tenant-payments';
import {
  availableKobo, PAGE_SIZE, transactionStatuses, transactionTypes,
  type ActivityPage, type WalletSummary,
} from '@/lib/tenant-wallet';

export async function walletActivity(userId: string, params = new URLSearchParams()): Promise<ActivityPage> {
  const page = Math.max(1, Math.min(1000000, parseInt(params.get('page') || '1', 10) || 1));
  const query = params.get('q')?.trim().slice(0, 120);
  const type = params.get('type') || '';
  const status = params.get('status') || '';
  const date = params.get('month');
  const where: Prisma.WalletTransactionWhereInput = { userId, wallet: { userId } };
  if (Object.hasOwn(transactionTypes, type)) where.type = type as keyof typeof transactionTypes;
  if (Object.hasOwn(transactionStatuses, status)) where.status = status as keyof typeof transactionStatuses;
  if (date && /^\d{4}-(0[1-9]|1[0-2])$/.test(date)) {
    const start = new Date(date + '-01T00:00:00+01:00');
    const [year, month] = date.split('-').map(Number);
    where.createdAt = { gte: start, lt: new Date(Date.UTC(year, month, 1, -1)) };
  }
  if (query) {
    const match = { contains: query.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' as const };
    where.OR = [{ description: match }, { reference: match }, { id: match }];
    for (const [key, label] of Object.entries(transactionTypes)) {
      if (label.toLowerCase().includes(query.toLowerCase())) where.OR.push({ type: key as keyof typeof transactionTypes });
    }
  }
  const [rows, total] = await prisma.$transaction([
    prisma.walletTransaction.findMany({
      where, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true, reference: true, description: true, createdAt: true, currency: true, fee: true,
        status: true, channel: true, type: true, amount: true, openingBalance: true, closingBalance: true,
      },
    }),
    prisma.walletTransaction.count({ where }),
  ]);
  return {
    total,
    items: rows.map(({ openingBalance, closingBalance, ...row }) => {
      const change = closingBalance.comparedTo(openingBalance);
      return {
        ...row, createdAt: row.createdAt.toISOString(), fee: Number(row.fee), amount: Number(row.amount),
        direction: row.status !== 'success' || change === 0 ? null : change > 0 ? 'in' : 'out',
      };
    }),
  };
}

type Totals = Pick<WalletSummary, 'incoming' | 'outgoing' | 'pendingDeposits'>;

export async function loadTenantWallet(userId: string) {
  const wallet = await prisma.wallet.findUnique({
    where: { userId },
    select: { id: true, balance: true, reservedBalance: true, currency: true, isLocked: true },
  });
  const zero = { incoming: 0, outgoing: 0, pendingDeposits: 0 };
  const summary: WalletSummary = {
    ...zero, reserved: Number(wallet?.reservedBalance ?? 0), currency: wallet?.currency ?? 'NGN',
    locked: wallet?.isLocked ?? false,
    available: availableKobo(Number(wallet?.balance ?? 0), Number(wallet?.reservedBalance ?? 0)) / 100,
  };
  if (!wallet) return { summary, month: zero, activity: { total: 0, items: [] } as ActivityPage };

  // A refund or adjustment can move money either way. Aggregate by actual ledger
  // change rather than transaction type, independently of the current page.
  const start = new Date(currentMonth() + '-01T00:00:00+01:00');
  const [activity, totals] = await Promise.all([
    walletActivity(userId),
    prisma.$queryRaw<Array<Totals & { recent: boolean }>>`
      SELECT created_at >= ${start} AS recent,
        COALESCE(SUM(GREATEST(closing_balance - opening_balance, 0)) FILTER (WHERE status = 'success'), 0)::float8 AS incoming,
        COALESCE(SUM(GREATEST(opening_balance - closing_balance, 0)) FILTER (WHERE status = 'success'), 0)::float8 AS outgoing,
        COALESCE(SUM(amount) FILTER (WHERE status = 'pending' AND type = 'deposit'), 0)::float8 AS "pendingDeposits"
      FROM wallet_transactions
      WHERE wallet_id = ${wallet.id} AND user_id = ${userId} AND currency = ${wallet.currency}
      GROUP BY 1
    `,
  ]);
  for (const key of Object.keys(zero) as (keyof Totals)[]) {
    summary[key] = totals.reduce((sum, row) => sum + row[key], 0);
  }
  return { summary, month: totals.find(row => row.recent) ?? zero, activity };
}

export type TenantWalletData = Awaited<ReturnType<typeof loadTenantWallet>>;
