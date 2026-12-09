import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { verifyStoredPayment } from '@/lib/verify-payment';

export async function GET(request: NextRequest, { params }: { params: Promise<{ reference: string }> }) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const { reference } = await params;
  return verifyStoredPayment({ reference }, auth.user);
}
