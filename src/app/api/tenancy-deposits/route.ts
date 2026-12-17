import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { canViewTenancyDeposit, serializeTenancyDeposit } from '@/lib/tenancy-deposits';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  const agreementId = request.nextUrl.searchParams.get('agreementId');
  if (!agreementId) return NextResponse.json({ error: 'agreementId is required' }, { status: 400 });

  const deposit = await prisma.tenancySecurityDeposit.findUnique({ where: { agreementId } });
  if (!deposit) return NextResponse.json({ success: true, data: null });
  if (!canViewTenancyDeposit(deposit, user)) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
  return NextResponse.json({ success: true, data: serializeTenancyDeposit(deposit) });
}
