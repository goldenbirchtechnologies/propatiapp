import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { walletActivity } from '@/lib/tenant-wallet-data';

export async function GET(request: NextRequest) {
  const auth = await withAuth(request, ['tenant']);
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json(await walletActivity(auth.user.id, request.nextUrl.searchParams), {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch {
    return NextResponse.json({ error: 'Could not load wallet activity.' }, { status: 503 });
  }
}
