import { NextRequest, NextResponse } from 'next/server';
import { TransactionStatus } from '@prisma/client';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  const auth = await withAuth(request, ['estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const statusParam = new URL(request.url).searchParams.get('status');
  const status = statusParam && Object.values(TransactionStatus).includes(statusParam as TransactionStatus) ? statusParam as TransactionStatus : undefined;
  const transactions = await prisma.transaction.findMany({
    where: { ...(status ? { status } : {}), OR: [
      { paystackData: { path: ['metadata', 'managedById'], equals: auth.user.id } },
      { paystackData: { path: ['managedById'], equals: auth.user.id } },
    ] },
    include: { listing: { select: { id: true, title: true, area: true } }, payer: { select: { id: true, fullName: true, email: true } }, payee: { select: { id: true, fullName: true, email: true } } },
    orderBy: { createdAt: 'desc' },
  });
  return NextResponse.json({ success: true, items: transactions.map(t => ({ ...t,
    amount: t.amount.toString(), platformFee: t.platformFee.toString(), agentCommission: t.agentCommission.toString(),
    payeeAmount: t.payeeAmount?.toString() ?? null,
  })) });
}
