import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { ElectricityServiceError, validateElectricityMeter } from '@/lib/electricity/service';
import { requirePlan } from '@/lib/entitlements';

const validateSchema = z.object({ disco: z.string().trim().max(80).optional().or(z.literal('')) });

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request, ['tenant', 'landlord', 'agent', 'estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  if (auth.user.role === 'estate_manager') {
    const denied = await requirePlan(auth.user.id, 'ESTATE_GROWTH');
    if (denied) return denied;
  }
  try {
    const { id } = await params;
    const input = validateSchema.parse(await request.json().catch(() => ({})));
    return NextResponse.json({ success: true, data: { meter: await validateElectricityMeter(id, auth.user, input.disco || undefined) } });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Select a valid DisCo before validating this meter.' }, { status: 400 });
    if (error instanceof ElectricityServiceError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('Electricity meter validation route failed:', error);
    return NextResponse.json({ error: 'Unable to validate this meter' }, { status: 502 });
  }
}

