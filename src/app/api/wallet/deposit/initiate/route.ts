import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { beginDeposit } from '@/lib/wallet-payments';
import { walletErrorResponse } from '../../response';

export async function POST(request: NextRequest) {
  const auth = await withAuth(request, ['tenant', 'landlord', 'agent', 'estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await request.json();
    return NextResponse.json({ success: true, ...await beginDeposit(auth.user, body?.amount) });
  } catch (error) {
    return walletErrorResponse(error);
  }
}
