import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { signingFailure } from '@/lib/agreements/signing-service';
import { checkDuty, dutyQuote } from '@/lib/stamp-duty-service';

export async function POST(request: NextRequest) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await request.json().catch(() => null);
    const agreementId = body?.agreementId;
    await checkDuty(agreementId, auth.user, body?.rrr, body?.simulate === true);
    return NextResponse.json(
      { success: true, data: await dutyQuote(agreementId, auth.user) },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error) {
    return signingFailure(error);
  }
}
