import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request, ['agent']);
  if (authResult instanceof NextResponse) return authResult;
  return NextResponse.json(
    {
      success: false,
      code: 'LEGACY_AGENT_PAYOUT_RETIRED',
      error:
        'Agent withdrawals must use /api/agent/withdrawals so funds are reserved and settled by Paystack.',
    },
    { status: 410 },
  );
}
