import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { signingFailure } from '@/lib/agreements/signing-service';
import { dutyQuote } from '@/lib/stamp-duty-service';

export async function GET(request: NextRequest) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const agreementId = request.nextUrl.searchParams.get('agreementId') || '';
    return NextResponse.json(
      { success: true, data: await dutyQuote(agreementId, auth.user) },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error) {
    return signingFailure(error);
  }
}
