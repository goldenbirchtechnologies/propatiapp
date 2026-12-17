import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { signingFailure } from '@/lib/agreements/signing-service';
import { confirmExemptAdjudication, dutyQuote, requestExemptAdjudication } from '@/lib/stamp-duty-service';

export async function POST(request: NextRequest) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const contentType = request.headers.get('content-type') || '';
    if (contentType.includes('multipart/form-data')) {
      const form = await request.formData();
      const agreementId = String(form.get('agreementId') || '');
      const reference = String(form.get('reference') || '').trim();
      const file = form.get('file');
      const document = file instanceof File ? Buffer.from(await file.arrayBuffer()) : undefined;
      if (document && document.length > 5 * 1024 * 1024) return NextResponse.json({ error: 'Maximum adjudication document size is 5 MB.' }, { status: 413 });
      await confirmExemptAdjudication(agreementId, auth.user, reference, document);
      return NextResponse.json({ success: true, data: await dutyQuote(agreementId, auth.user) });
    }
    const body = await request.json();
    const agreementId = String(body?.agreementId || '');
    await requestExemptAdjudication(agreementId, auth.user);
    return NextResponse.json({ success: true, data: await dutyQuote(agreementId, auth.user) });
  } catch (error) {
    return signingFailure(error);
  }
}
