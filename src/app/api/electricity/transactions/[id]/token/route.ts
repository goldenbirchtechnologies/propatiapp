import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { decryptElectricityToken } from '@/lib/electricity/token-vault';
import { requirePlan } from '@/lib/entitlements';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await withAuth(request, ['tenant', 'landlord', 'agent', 'estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;

  const transaction = await prisma.electricityTransaction.findUnique({
    where: { id },
    select: { id: true, purchaserId: true, tokenCiphertext: true, tokenDeliveryStatus: true, reference: true },
  });
  if (!transaction || (auth.user.role !== 'admin' && transaction.purchaserId !== auth.user.id)) {
    return NextResponse.json({ error: 'Transaction not found' }, { status: 404 });
  }
  if (auth.user.role === 'estate_manager') {
    const denied = await requirePlan(auth.user.id, 'ESTATE_GROWTH');
    if (denied) return denied;
  }
  if (transaction.tokenDeliveryStatus !== 'delivered' || !transaction.tokenCiphertext) {
    return NextResponse.json({ error: 'Token is not available yet' }, { status: 409 });
  }

  let token: string;
  try {
    token = decryptElectricityToken(transaction.tokenCiphertext);
  } catch (error) {
    console.error('Electricity token could not be decrypted');
    const message = error instanceof Error && error.message.includes('not configured')
      ? 'Token retrieval is not configured on this server'
      : 'Token retrieval is temporarily unavailable';
    return NextResponse.json({ error: message }, { status: 503 });
  }

  await prisma.electricityAuditLog.create({
    data: {
      actorId: auth.user.id,
      action: 'token_retrieved',
      targetType: 'electricity_transaction',
      targetId: transaction.id,
      details: { reference: transaction.reference },
    },
  });
  return NextResponse.json({ success: true, data: { token } }, { headers: { 'Cache-Control': 'no-store, private' } });
}
