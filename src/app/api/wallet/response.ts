import { NextResponse } from 'next/server';
import { WalletError } from '@/lib/wallet-payments';

export function walletErrorResponse(error: unknown) {
  if (error instanceof WalletError) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
  }
  if (error instanceof SyntaxError) {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }
  return NextResponse.json({
    error: 'We couldn’t confirm this request. Check your wallet activity before trying again.',
  }, { status: 502 });
}
