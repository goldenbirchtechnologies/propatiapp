import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { ElectricityServiceError, validateElectricityMeter } from '@/lib/electricity/service';
import { requirePlan } from '@/lib/entitlements';

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request, ['tenant', 'landlord', 'agent', 'estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  if (auth.user.role === 'estate_manager') {
    const denied = await requirePlan(auth.user.id, 'ESTATE_GROWTH');
    if (denied) return denied;
  }
  try {
    const { id } = await params;
    return NextResponse.json({ success: true, data: { meter: await validateElectricityMeter(id, auth.user) } });
  } catch (error) {
    if (error instanceof ElectricityServiceError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('Electricity meter validation route failed:', error);
    return NextResponse.json({ error: 'Unable to validate this meter' }, { status: 502 });
  }
}

