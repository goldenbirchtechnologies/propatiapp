import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { cloudinary } from '@/lib/cloudinary';
import { prisma } from '@/lib/prisma';

const PRIVATE_DOCUMENT_REFERENCE = /^private:cloudinary:(.+):([a-z0-9]+)$/i;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authResult = await withAuth(request, ['tenant']);
  if (authResult instanceof NextResponse) return authResult;

  const { id } = await params;

  try {
    const document = await prisma.document.findFirst({
      where: { id, uploadedById: authResult.user.id },
      select: { id: true, url: true, accessControl: true },
    });

    if (!document || document.accessControl !== 'private') {
      return NextResponse.json({ error: 'Document not found' }, { status: 404 });
    }

    const reference = PRIVATE_DOCUMENT_REFERENCE.exec(document.url);
    if (!reference) {
      return NextResponse.json(
        { error: 'This legacy document must be re-uploaded before secure access is available' },
        { status: 410 },
      );
    }

    if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
      return NextResponse.json({ error: 'Secure document access is temporarily unavailable' }, { status: 503 });
    }

    const [, publicId, format] = reference;
    const signedUrl = cloudinary.utils.private_download_url(publicId, format, {
      resource_type: 'raw',
      type: 'authenticated',
      expires_at: Math.floor(Date.now() / 1000) + 300,
    });

    await prisma.documentAccessLog.create({
      data: {
        documentId: document.id,
        userId: authResult.user.id,
        action: 'download',
        ipAddress: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null,
        userAgent: request.headers.get('user-agent'),
      },
    }).catch((error) => {
      console.error('[GET tenant document] access log failed', error);
    });

    return NextResponse.redirect(signedUrl, {
      status: 302,
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    console.error('[GET tenant document] failed', error);
    return NextResponse.json({ error: 'Document temporarily unavailable' }, { status: 503 });
  }
}
