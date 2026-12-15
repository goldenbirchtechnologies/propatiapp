import { NextRequest, NextResponse } from 'next/server';
import { verifyEvidence } from '@/lib/stamp-duty-service';
import { signingFailure } from '@/lib/agreements/signing-service';

export async function GET(request: NextRequest, { params }: { params: Promise<{ hash: string }> }) {
  try {
    const { e, d } = await verifyEvidence((await params).hash);
    const sample = e.mode !== 'live';
    const headers = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };
    if (request.headers.get('accept')?.includes('text/html')) {
      return new NextResponse(
        `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>PropatiBox | Stamp duty verification</title>
 <main style="max-width:38rem;margin:12vh auto;padding:20px;font:17px/1.6 system-ui;color:#142c35;overflow-wrap:anywhere">
 <strong>PropatiBox / Agreement verification</strong><h1>${sample ? 'Sample only · No tax paid' : 'Certificate on file'}</h1>
 <p>Recorded ${d.issuedAt!.toISOString().slice(0, 10)}. Compare the SHA-256 digest of your complete PDF with the stored copy below.</p>
 <code>${e.stampedHash}</code><p>This check confirms the files recorded by PropatiBox. Contact the issuing authority to validate the certificate.</p></main></html>`,
        {
          headers: {
            ...headers,
            'Content-Type': 'text/html; charset=utf-8',
            'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
          },
        }
      );
    }
    return NextResponse.json(
      { verified: !sample, sample, issuedAt: d.issuedAt, stampedHash: e.stampedHash },
      { headers }
    );
  } catch (error) {
    return signingFailure(error);
  }
}
