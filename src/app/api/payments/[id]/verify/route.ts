import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { verifyStoredPayment } from '@/lib/verify-payment';

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  return verifyStoredPayment({ id }, auth.user);
}
