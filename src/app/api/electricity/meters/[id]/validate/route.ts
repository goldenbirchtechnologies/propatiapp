import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { ElectricityServiceError, validateElectricityMeter } from '@/lib/electricity/service';

const roles = ['tenant', 'landlord', 'agent', 'estate_manager', 'admin'] as const;

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request, [...roles]);
  if (auth instanceof NextResponse) return auth;
  try {
    const { id } = await params;
    const meter = await validateElectricityMeter(id, auth.user);
    return NextResponse.json({ success: true, data: { meter } });
  } catch (error) {
    if (error instanceof ElectricityServiceError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('Electricity meter validation route failed:', error);
    return NextResponse.json({ error: 'Unable to validate this meter' }, { status: 502 });
  }
}

