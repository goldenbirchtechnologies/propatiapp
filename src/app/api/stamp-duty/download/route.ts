import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { signingFailure } from '@/lib/agreements/signing-service';
import { downloadDuty } from '@/lib/stamp-duty-service';

export async function GET(request: NextRequest) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const agreementId = request.nextUrl.searchParams.get('agreementId') || '';
    const cert = request.nextUrl.searchParams.get('file') === 'certificate';
    const { bytes, sample } = await downloadDuty(agreementId, auth.user, cert);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition':
          (request.nextUrl.searchParams.get('view') === '1' ? 'inline' : 'attachment') +
          '; filename="' +
          (sample ? 'SAMPLE-' : '') +
          (cert ? 'certificate' : 'signed-stamped-agreement') +
          '.pdf"',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    return signingFailure(error);
  }
}
