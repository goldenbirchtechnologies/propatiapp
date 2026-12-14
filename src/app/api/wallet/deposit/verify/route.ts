import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { checkWalletPayment } from '@/lib/wallet-payments';
import { walletErrorResponse } from '../../response';

export async function GET(request: NextRequest) {
  const auth = await withAuth(request, ['tenant', 'landlord', 'agent', 'estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const reference = request.nextUrl.searchParams.get('reference') ?? '';
  if (!reference.startsWith('wdep-')) return NextResponse.json({ error: 'Invalid deposit reference.' }, { status: 400 });
  try {
    const transaction = await checkWalletPayment(auth.user.id, reference);
    return NextResponse.json({ ...transaction, success: transaction.status === 'success', transaction }, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    return walletErrorResponse(error);
  }
}
