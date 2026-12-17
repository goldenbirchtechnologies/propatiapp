import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { createElectricityPurchase, ElectricityServiceError } from '@/lib/electricity/service';
import { requirePlan } from '@/lib/entitlements';

const purchaseSchema = z.object({
  meterId: z.string().trim().min(1).max(100),
  amount: z.union([z.number(), z.string().trim().min(1)]).transform(Number).refine(Number.isSafeInteger),
  idempotencyKey: z.string().trim().min(8).max(120).optional(),
});

export async function POST(request: NextRequest) {
  const auth = await withAuth(request, ['tenant', 'landlord', 'agent', 'estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  if (auth.user.role === 'estate_manager') {
    const denied = await requirePlan(auth.user.id, 'ESTATE_GROWTH');
    if (denied) return denied;
  }
  try {
    const input = purchaseSchema.parse(await request.json());
    const result = await createElectricityPurchase({ meterId: input.meterId, amount: input.amount, idempotencyKey: input.idempotencyKey, user: auth.user });
    return NextResponse.json({ success: true, existing: result.existing, authorizationUrl: result.authorizationUrl, data: { id: result.transaction.id, reference: result.transaction.reference, amount: result.transaction.amount.toString(), paymentStatus: result.transaction.paymentStatus, vendingStatus: result.transaction.vendingStatus } }, { status: result.existing ? 200 : 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Enter a valid meter and whole naira amount.' }, { status: 400 });
    if (error instanceof ElectricityServiceError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('Electricity purchase initialization failed:', error);
    return NextResponse.json({ error: 'Unable to initialize electricity payment.' }, { status: 502 });
  }
}

