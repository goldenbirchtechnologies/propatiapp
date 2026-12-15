import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { signingFailure } from '@/lib/agreements/signing-service';
import { attachCertificate, dutyQuote } from '@/lib/stamp-duty-service';

export async function POST(request: NextRequest) {
  const auth = await withAuth(request, ['admin']);
  if (auth instanceof NextResponse) return auth;
  try {
    if (Number(request.headers.get('content-length')) > 5500000)
      return NextResponse.json({ error: 'Maximum certificate size is 5 MB.' }, { status: 413 });
    const form = await request.formData();
    const agreementId = String(form.get('agreementId') || '');
    const pdf = form.get('file');
    if (!(pdf instanceof File) || form.get('confirmed') !== 'yes' || pdf.size > 5242880)
      return NextResponse.json(
        { error: 'Upload and confirm the matching authority PDF (up to 5 MB).' },
        { status: 400 }
      );
    await attachCertificate(
      agreementId,
      auth.user,
      String(form.get('number') || '').trim(),
      Buffer.from(await pdf.arrayBuffer()),
      String(form.get('rrr') || '')
    );
    return NextResponse.json(
      { success: true, data: await dutyQuote(agreementId, auth.user) },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error) {
    return signingFailure(error);
  }
}
