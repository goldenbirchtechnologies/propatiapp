import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { ElectricityServiceError, verifyElectricityPayment } from '@/lib/electricity/service';

export async function GET(request: NextRequest) {
  const auth = await withAuth(request, ['tenant', 'landlord', 'agent', 'estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const reference = request.nextUrl.searchParams.get('reference')?.trim();
  if (!reference) return NextResponse.json({ error: 'Payment reference is required.' }, { status: 400 });
  try {
    const transaction = await verifyElectricityPayment(reference, auth.user);
    return NextResponse.json({ success: true, data: transaction }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof ElectricityServiceError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('Electricity payment verification failed:', error);
    return NextResponse.json({ error: 'Electricity payment verification is temporarily unavailable.' }, { status: 503 });
  }
}

