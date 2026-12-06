import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import {
  retryAgentWithdrawal,
  WithdrawalError,
} from '@/lib/agent-withdrawals';
import { PaystackApiError } from '@/lib/paystack';

export const runtime = 'nodejs';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authResult = await withAuth(request, ['agent']);
  if (authResult instanceof NextResponse) return authResult;

  try {
    const { id } = await params;
    const withdrawal = await retryAgentWithdrawal(authResult.user.id, id);
    return NextResponse.json({ success: true, data: withdrawal });
  } catch (error) {
    if (error instanceof WithdrawalError) {
      return NextResponse.json(
        { success: false, error: error.message, code: error.code },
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
    console.error('[agent/withdrawals/retry] failed:', error);
    return NextResponse.json(
      { success: false, error: 'Unable to check the transfer status.' },
      { status: 500 },
    );
  }
}
