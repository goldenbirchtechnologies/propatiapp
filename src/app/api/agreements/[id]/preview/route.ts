import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { signingContext, signingFailure } from '@/lib/agreements/signing-service';

// Older clients request HTML for an iframe. Keep that contract but always
// display the same stored document that the signature endpoint uses.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const { id } = await params;
    const { a, complete } = await signingContext(id, auth.user);
    const url = '/api/agreements/' + encodeURIComponent(id) + '/pdf';
    if (request.nextUrl.searchParams.get('download') === '1') {
      return NextResponse.redirect(new URL(url + (complete ? '' : '?preview=1'), request.url));
    }
    const html =
      '<iframe title="Agreement PDF" style="position:absolute;inset:0;border:0;width:100%;height:100%" src="' +
      url +
      '?preview=1"></iframe>';
    const headers = { 'Cache-Control': 'private, no-store' };
    if (request.nextUrl.searchParams.get('format') === 'html') {
      return new NextResponse(html, {
        headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' },
      });
    }
    return NextResponse.json(
      { success: true, data: { html, agreementId: id, type: a.type, status: a.status } },
      { headers }
    );
  } catch (error) {
    return signingFailure(error);
  }
}
