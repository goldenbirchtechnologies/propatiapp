import { NextRequest, NextResponse } from 'next/server';
import { z, ZodError } from 'zod';
import { withAuth } from '@/lib/api-auth';
import {
  getAgentPayoutAccount,
  updateAgentPayoutAccount,
  WithdrawalError,
} from '@/lib/agent-withdrawals';
import { PaystackApiError } from '@/lib/paystack';

export const runtime = 'nodejs';

const schema = z.object({
  accountNumber: z.string().regex(/^\d{10}$/),
  bankCode: z.string().min(3).max(8),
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
  console.error('[agent/withdrawals/bank-account] failed:', error);
  return NextResponse.json(
    { success: false, error: 'Unable to verify the payout account.' },
    { status: 500 },
  );
}

export async function GET(request: NextRequest) {
  const authResult = await withAuth(request, ['agent']);
  if (authResult instanceof NextResponse) return authResult;
  try {
    return NextResponse.json({
      success: true,
      data: await getAgentPayoutAccount(authResult.user.id),
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request, ['agent']);
  if (authResult instanceof NextResponse) return authResult;
  try {
    const parsed = schema.parse(await request.json());
    const account = await updateAgentPayoutAccount(authResult.user.id, parsed);
    return NextResponse.json({ success: true, data: account });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        {
          success: false,
          error: 'Enter a valid 10-digit account number and bank.',
          details: error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }
    return errorResponse(error);
  }
}
