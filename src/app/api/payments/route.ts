import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { paginationSchema, recordIdSchema } from '@/lib/validators';
import { prisma } from '@/lib/prisma';
import { TransactionStatus, TransactionType, UserRole } from '@prisma/client';
import { z } from 'zod';

export async function GET(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const searchParams = request.nextUrl.searchParams;
    const params = Object.fromEntries(searchParams.entries());
    const { page, limit, sort, order, ...filters } = paginationSchema.extend({
      status: z.enum(Object.values(TransactionStatus) as [string, ...string[]]).optional(),
      type: z.enum(Object.values(TransactionType) as [string, ...string[]]).optional(),
      listingId: recordIdSchema.optional(),
      agreementId: recordIdSchema.optional(),
    }).parse(params);

    const skip = (page - 1) * limit;
    const take = limit;

    // Build where clause based on user role
    const where: Record<string, unknown> = {};

    if (user.role === 'admin') {
      // Admin can see all
    } else if (user.role === 'agent') {
      where.OR = [{ payerId: user.id }, { payeeId: user.id }, { agentId: user.id }];
    } else {
      where.OR = [{ payerId: user.id }, { payeeId: user.id }];
    }

    if (filters.status) where.status = filters.status;
    if (filters.type) where.type = filters.type;
    if (filters.listingId) where.listingId = filters.listingId;
    if (filters.agreementId) where.agreementId = filters.agreementId;

    let orderBy: Record<string, string> = { createdAt: 'desc' };
    if (sort) {
      const sortField = sort.replace(/^[-+]/, '');
      const sortOrder = sort.startsWith('-') ? 'desc' : 'asc';
      orderBy = { [sortField]: sortOrder };
    }

    const [transactions, total] = await Promise.all([
      prisma.transaction.findMany({
        where,
        orderBy,
        skip,
        take,
        include: {
          listing: { select: { id: true, title: true, area: true } },
          payer: { select: { id: true, fullName: true, email: true } },
          payee: { select: { id: true, fullName: true, email: true } },
          agent: { select: { id: true, fullName: true, email: true, agentTier: true } },
          agreements: { select: { id: true, type: true, status: true } },
        },
      }),
      prisma.transaction.count({ where }),
    ]);

    // Format amounts for display
    const formatted = transactions.map((txn) => ({
      ...txn,
      amountFormatted: (Number(txn.amount) / 100).toLocaleString('en-NG', {
        style: 'currency',
        currency: 'NGN',
        minimumFractionDigits: 0,
      }),
      platformFeeFormatted: (Number(txn.platformFee) / 100).toLocaleString('en-NG', {
        style: 'currency',
        currency: 'NGN',
        minimumFractionDigits: 0,
      }),
      agentCommissionFormatted: (Number(txn.agentCommission) / 100).toLocaleString('en-NG', {
        style: 'currency',
        currency: 'NGN',
        minimumFractionDigits: 0,
      }),
      payeeAmountFormatted: txn.payeeAmount
        ? (Number(txn.payeeAmount) / 100).toLocaleString('en-NG', {
            style: 'currency',
            currency: 'NGN',
            minimumFractionDigits: 0,
          })
        : null,
    }));

    return NextResponse.json({
      success: true,
      data: formatted,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    console.error('Payments GET error:', error);
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ error: 'Invalid query parameters', details: error }, { status: 400 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request:NextRequest){
  const {POST:initiate}=await import('./initiate/route')
  const response=await initiate(request)
  if(!response.ok)return response
  return NextResponse.json({success:true,data:await response.json()},{status:201})
}
