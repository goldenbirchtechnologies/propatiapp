import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { ElectricityServiceError, reconcileElectricityTransaction } from '@/lib/electricity/service';
import { requirePlan } from '@/lib/entitlements';
import { prisma } from '@/lib/prisma';

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request, ['tenant', 'landlord', 'agent', 'estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  try {
    const { id } = await params;
    const transaction = await prisma.electricityTransaction.findUnique({ where: { id }, select: { purchaserId: true } });
    if (!transaction || (auth.user.role !== 'admin' && transaction.purchaserId !== auth.user.id)) return NextResponse.json({ error: 'Transaction not found' }, { status: 404 });
    if (auth.user.role === 'estate_manager') {
      const denied = await requirePlan(auth.user.id, 'ESTATE_GROWTH');
      if (denied) return denied;
    }
    return NextResponse.json({ success: true, data: await reconcileElectricityTransaction(id, auth.user.id) });
  } catch (error) {
    if (error instanceof ElectricityServiceError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('Electricity transaction reconciliation failed:', error);
    return NextResponse.json({ error: 'Unable to reconcile electricity transaction.' }, { status: 502 });
  }
}

