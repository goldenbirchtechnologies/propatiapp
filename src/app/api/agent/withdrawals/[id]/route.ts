import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { getAgentWithdrawal } from '@/lib/agent-withdrawals';

export const runtime = 'nodejs';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authResult = await withAuth(request, ['agent']);
  if (authResult instanceof NextResponse) return authResult;

  const { id } = await params;
  const withdrawal = await getAgentWithdrawal(authResult.user.id, id);
  if (!withdrawal) {
    return NextResponse.json(
      { success: false, error: 'Withdrawal not found.' },
      { status: 404 },
    );
  }
  return NextResponse.json({ success: true, data: withdrawal });
}
