import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { canAccessConversation } from '@/lib/conversation-access';
import { cloudinary } from '@/lib/cloudinary';
import { prisma } from '@/lib/prisma';

type RouteProps = { params: Promise<{ id: string; messageId: string }> };
const PRIVATE_ATTACHMENT_REFERENCE = /^private:cloudinary:(image|raw|video):(.+):([a-z0-9]+)$/i;

export async function GET(request: NextRequest, { params }: RouteProps) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  const { id, messageId } = await params;

  try {
    const message = await prisma.message.findFirst({
      where: { id: messageId, conversationId: id },
      select: {
        id: true,
        attachmentUrl: true,
        conversation: {
          select: {
            id: true, bookingId: true, listingId: true, propertyId: true, landlordId: true,
            tenantId: true, agentId: true, orgId: true, participants: true, status: true,
          },
        },
      },
    });
    if (!message || !await canAccessConversation(user, message.conversation)) {
      return NextResponse.json({ error: 'Attachment not found.' }, { status: 404 });
    }
    const reference = PRIVATE_ATTACHMENT_REFERENCE.exec(message.attachmentUrl ?? '');
    if (!reference) return NextResponse.json({ error: 'Attachment not found.' }, { status: 404 });
    if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
      return NextResponse.json({ error: 'Secure attachment access is temporarily unavailable.' }, { status: 503 });
    }

    const [, resourceType, publicId, format] = reference;
    const signedUrl = cloudinary.utils.private_download_url(publicId, format, {
      resource_type: resourceType,
      type: 'authenticated',
      expires_at: Math.floor(Date.now() / 1000) + 300,
    });
    return NextResponse.redirect(signedUrl, { status: 302, headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('[conversation attachment] download failed', error);
    return NextResponse.json({ error: 'Attachment temporarily unavailable.' }, { status: 503 });
  }
}
