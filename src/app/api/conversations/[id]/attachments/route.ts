import { alertData } from '@/i18n/alert-data';
import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { canAccessConversation, parseConversationParticipants } from '@/lib/conversation-access';
import { cloudinary } from '@/lib/cloudinary';
import { prisma } from '@/lib/prisma';
import { Prisma } from '@prisma/client';

type RouteProps = { params: Promise<{ id: string }> };

const FILE_TYPES: Record<string, { attachmentType: 'image' | 'document' | 'video'; resourceType: 'image' | 'raw' | 'video'; extension: string }> = {
  'image/jpeg': { attachmentType: 'image', resourceType: 'image', extension: 'jpg' },
  'image/png': { attachmentType: 'image', resourceType: 'image', extension: 'png' },
  'image/webp': { attachmentType: 'image', resourceType: 'image', extension: 'webp' },
  'application/pdf': { attachmentType: 'document', resourceType: 'raw', extension: 'pdf' },
  'application/msword': { attachmentType: 'document', resourceType: 'raw', extension: 'doc' },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': { attachmentType: 'document', resourceType: 'raw', extension: 'docx' },
  'video/mp4': { attachmentType: 'video', resourceType: 'video', extension: 'mp4' },
  'video/webm': { attachmentType: 'video', resourceType: 'video', extension: 'webm' },
};

export async function POST(request: NextRequest, { params }: RouteProps) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  const { id } = await params;

  let uploadedPublicId: string | null = null;
  let uploadedResourceType: 'image' | 'raw' | 'video' | null = null;
  try {
    const conversation = await prisma.conversation.findUnique({
      where: { id },
      select: {
        id: true, bookingId: true, listingId: true, propertyId: true, landlordId: true,
        tenantId: true, agentId: true, orgId: true, participants: true, unreadCounts: true,
        status: true, listing: { select: { title: true } },
      },
    });
    if (!conversation) return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 });
    if (!await canAccessConversation(user, conversation)) return NextResponse.json({ error: 'You do not have access to this conversation.' }, { status: 403 });
    if (conversation.status !== 'active') return NextResponse.json({ error: 'Reopen this conversation before sending an attachment.' }, { status: 409 });
    if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
      return NextResponse.json({ error: 'Secure attachment storage is not configured yet.' }, { status: 503 });
    }

    const formData = await request.formData();
    const file = formData.get('file');
    const content = typeof formData.get('content') === 'string' ? String(formData.get('content')).trim() : '';
    if (!(file instanceof File) || file.size <= 0) return NextResponse.json({ error: 'Choose a file to attach.' }, { status: 400 });
    if (content.length > 5000) return NextResponse.json({ error: 'Messages can contain up to 5,000 characters.' }, { status: 400 });
    const fileType = FILE_TYPES[file.type];
    if (!fileType) return NextResponse.json({ error: 'Choose a JPG, PNG, WebP, PDF, DOC, DOCX, MP4, or WebM file.' }, { status: 400 });
    const maxBytes = fileType.attachmentType === 'video' ? 25 * 1024 * 1024 : 10 * 1024 * 1024;
    if (file.size > maxBytes) return NextResponse.json({ error: fileType.attachmentType === 'video' ? 'Videos must be 25 MB or smaller.' : 'Images and documents must be 10 MB or smaller.' }, { status: 413 });

    const bytes = Buffer.from(await file.arrayBuffer());
    const dataUri = `data:${file.type};base64,${bytes.toString('base64')}`;
    const upload = await cloudinary.uploader.upload(dataUri, {
      folder: `propati/conversations/${id}`,
      resource_type: fileType.resourceType,
      type: 'authenticated',
      tags: ['propati', 'conversation-attachment'],
    });
    uploadedPublicId = upload.public_id;
    uploadedResourceType = fileType.resourceType;

    const storedReference = `private:cloudinary:${fileType.resourceType}:${upload.public_id}:${fileType.extension}`;
    const unreadCounts = conversation.unreadCounts && typeof conversation.unreadCounts === 'object' && !Array.isArray(conversation.unreadCounts)
      ? { ...(conversation.unreadCounts as Record<string, number>) }
      : {};
    const participants = parseConversationParticipants(conversation.participants);
    const recipients = Array.from(new Set([
      ...participants.filter((participant) => participant.userId !== user.id).map((participant) => participant.userId),
      ...[conversation.landlordId, conversation.tenantId, conversation.agentId].filter((participantId): participantId is string => !!participantId && participantId !== user.id),
    ]));
    recipients.forEach((recipientId) => { unreadCounts[recipientId] = (unreadCounts[recipientId] ?? 0) + 1; });

    const message = await prisma.$transaction(async (database) => {
      const created = await database.message.create({
        data: {
          conversationId: id,
          senderId: user.id,
          content,
          attachmentUrl: storedReference,
          attachmentType: fileType.attachmentType,
        },
        include: { sender: { select: { id: true, fullName: true, avatarUrl: true, role: true } } },
      });
      await database.conversation.update({
        where: { id },
        data: { lastMessage: content || `Shared a ${fileType.attachmentType}`, lastMessageAt: created.createdAt, unreadCounts: unreadCounts as Prisma.InputJsonObject },
      });
      await Promise.all(recipients.map((recipientId) => database.notification.create({
        data: {
          userId: recipientId,
          type: 'message',
          title: 'New Message',
          body: `${user.fullName} shared a ${fileType.attachmentType}${content ? `: ${content.substring(0, 80)}` : ''}`,
          data: { alert: alertData('attachment', { name: user.fullName, file: fileType.attachmentType, excerpt: content ? ': ' + content.substring(0, 80) : '' }), conversationId: id, messageId: created.id, listingId: conversation.listingId, bookingId: conversation.bookingId },
        },
      })));
      return created;
    });

    return NextResponse.json({
      success: true,
      data: { ...message, attachmentUrl: `/api/conversations/${id}/attachments/${message.id}` },
    }, { status: 201 });
  } catch (error) {
    if (uploadedPublicId && uploadedResourceType) {
      await cloudinary.uploader.destroy(uploadedPublicId, { resource_type: uploadedResourceType, type: 'authenticated' }).catch(() => undefined);
    }
    console.error('[conversation attachment] upload failed', error);
    return NextResponse.json({ error: 'The attachment could not be sent. Please retry.' }, { status: 500 });
  }
}
