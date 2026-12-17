import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { requestTenancyDepositRefund } from '@/lib/tenancy-deposits';

export const runtime = 'nodejs';

const schema = z.object({ reason: z.string().trim().max(500).optional() });

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authResult = await withAuth(request, ['tenant']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  const { id } = await params;

  try {
    const body = await request.json().catch(() => ({}));
    const result = await requestTenancyDepositRefund({ id, tenantId: user.id, reason: schema.parse(body).reason });
    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    const code = error instanceof Error ? error.message : 'REFUND_REQUEST_FAILED';
    const status = code === 'FORBIDDEN' ? 403 : code === 'DEPOSIT_NOT_FOUND' ? 404 : ['DEPOSIT_NOT_REFUNDABLE', 'TENANCY_ACTIVE'].includes(code) ? 409 : 400;
    return NextResponse.json({ error: code }, { status });
  }
}
