import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import {
  cloudFile,
  signingContext,
  signingFile,
  signingFailure,
} from '@/lib/agreements/signing-service';
import { SigningError } from '@/lib/agreements/signing';
import { stringFrom } from '@/lib/agreements/catalog';
import { sha256Hex } from '@/lib/legal-hash';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const { id } = await params;
    const ctx = await signingContext(id, auth.user);
    const preview = request.nextUrl.searchParams.get('preview') === '1';
    const expected = request.nextUrl.searchParams.get('hash');
    if (!preview && !ctx.complete)
      throw new SigningError('All required parties must sign before download.', 409);
    const saved = await prisma.agreementSigningFile.findUnique({
      where: { agreementId: id },
      select: { current: true, currentHash: true },
    });
    let bytes: Buffer;
    if (!saved && ctx.complete) {
      const url = ctx.a.pdfUrl || stringFrom(ctx.vars.pdfUrl);
      if (!url || url.startsWith('/'))
        throw new SigningError(
          'No original signed PDF is available for this older agreement.',
          404
        );
      bytes = await cloudFile(url);
      if (bytes.subarray(0, 5).toString() !== '%PDF-')
        throw new SigningError('Stored copy is not a PDF.', 422);
    } else {
      const file = saved ?? (await signingFile(ctx));
      bytes = file.current;
      if (sha256Hex(bytes) !== file.currentHash || (expected && expected !== file.currentHash))
        throw new SigningError('The PDF has changed. Refresh and review it again.', 409);
    }
    if (ctx.a.pdfContentHash && ctx.a.pdfContentHash !== sha256Hex(bytes))
      throw new SigningError('Signed PDF integrity check failed.', 409);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        'Content-Type': 'application/pdf',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Disposition':
          (preview ? 'inline' : 'attachment') +
          '; filename="agreement-' +
          id +
          (ctx.complete ? '-signed' : '-review') +
          '.pdf"',
      },
    });
  } catch (error) {
    return signingFailure(error);
  }
}
