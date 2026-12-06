import { NextRequest, NextResponse } from 'next/server';
import { AgentWithdrawalStatus } from '@prisma/client';
import { z, ZodError } from 'zod';
import { withAuth } from '@/lib/api-auth';
import {
  createAgentWithdrawal,
  getAgentWithdrawalOverview,
  listAgentWithdrawals,
  WithdrawalError,
  type WithdrawalListOptions,
} from '@/lib/agent-withdrawals';
import { PaystackApiError } from '@/lib/paystack';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const createSchema = z.object({
  amount: z.coerce
    .number()
    .finite()
    .positive()
    .refine(
      (value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6,
      'Amount can have at most two decimal places.',
    ),
  idempotencyKey: z.string().uuid(),
  confirmed: z.literal(true),
});

function errorResponse(error: unknown) {
  if (error instanceof WithdrawalError) {
    return NextResponse.json(
      {
        success: false,
        error: error.message,
        code: error.code,
        details: error.details,
      },
      { status: error.status },
    );
  }

  if (error instanceof PaystackApiError) {
    return NextResponse.json(
      {
        success: false,
        error: error.paystackMessage || error.message,
        code: 'PAYSTACK_ERROR',
      },
      { status: error.status && error.status < 500 ? 422 : 502 },
    );
  }

  console.error('[agent/withdrawals] request failed:', error);
  return NextResponse.json(
    {
      success: false,
      error: 'Unable to process the withdrawal request right now.',
      code: 'WITHDRAWAL_REQUEST_FAILED',
    },
    { status: 500 },
  );
}

export async function GET(request: NextRequest) {
  const authResult = await withAuth(request, ['agent']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const params = request.nextUrl.searchParams;
    const statusParam = params.get('status') || 'all';
    const validStatuses = new Set<string>([
      'all',
      'pending',
      ...Object.values(AgentWithdrawalStatus),
    ]);
    if (!validStatuses.has(statusParam)) {
      return NextResponse.json(
        { success: false, error: 'Invalid withdrawal status filter.' },
        { status: 400 },
      );
    }

    const options: WithdrawalListOptions = {
      page: Number(params.get('page') || 1),
      limit: Number(params.get('limit') || 20),
      status: statusParam as WithdrawalListOptions['status'],
      search: params.get('search') || undefined,
      startDate: params.get('startDate') || undefined,
      endDate: params.get('endDate') || undefined,
    };

    const [overview, history] = await Promise.all([
      getAgentWithdrawalOverview(user.id),
      listAgentWithdrawals(user.id, options),
    ]);

    return NextResponse.json({
      success: true,
      data: { overview, history },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request, ['agent']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const body = await request.json();
    const parsed = createSchema.parse(body);
    const result = await createAgentWithdrawal({
      userId: user.id,
      amount: parsed.amount,
      idempotencyKey: parsed.idempotencyKey,
    });

    return NextResponse.json(
      {
        success: true,
        duplicate: result.duplicate,
        data: result.withdrawal,
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        {
          success: false,
          error: 'Check the withdrawal amount and confirmation.',
          code: 'INVALID_WITHDRAWAL_REQUEST',
          details: error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }
    return errorResponse(error);
  }
}
