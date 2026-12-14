import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { checkWalletPayment, requestWithdrawal } from '@/lib/wallet-payments';
import { walletErrorResponse } from '../../response';

export async function POST(request: NextRequest) {
  const auth = await withAuth(request, ['tenant']);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await request.json();
    if (body?.action === 'check' && typeof body.reference === 'string' && body.reference.startsWith('twd-')) {
      return NextResponse.json(await checkWalletPayment(auth.user.id, body.reference));
    }
    return NextResponse.json(await requestWithdrawal(auth.user.id, body));
  } catch (error) {
    return walletErrorResponse(error);
  }
}
