import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { canViewTenancyDeposit, getTenancyDeposit, serializeTenancyDeposit } from '@/lib/tenancy-deposits';

export const runtime = 'nodejs';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  const { id } = await params;

  const deposit = await getTenancyDeposit(id);
  if (!deposit) return NextResponse.json({ error: 'Caution deposit not found' }, { status: 404 });
  if (!canViewTenancyDeposit(deposit, user)) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });

  return NextResponse.json({ success: true, data: serializeTenancyDeposit(deposit) });
}
