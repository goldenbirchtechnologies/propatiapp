import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { approveTenancyDepositRefund } from '@/lib/tenancy-deposits';

export const runtime = 'nodejs';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authResult = await withAuth(request, ['admin', 'landlord']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  const { id } = await params;

  try {
    const result = await approveTenancyDepositRefund({ id, actorId: user.id, actorRole: user.role });
    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    const code = error instanceof Error ? error.message : 'REFUND_FAILED';
    const status = code === 'FORBIDDEN' ? 403 : code === 'DEPOSIT_NOT_FOUND' ? 404 : code === 'PAYSTACK_REFERENCE_MISSING' ? 422 : code === 'DEPOSIT_NOT_REFUNDABLE' || code === 'DEDUCTIONS_REQUIRE_REVIEW' ? 409 : 502;
    return NextResponse.json({ error: code, message: code === 'DEDUCTIONS_REQUIRE_REVIEW' ? 'This deposit has deductions and requires a separate evidence/dispute review.' : undefined }, { status });
  }
}
