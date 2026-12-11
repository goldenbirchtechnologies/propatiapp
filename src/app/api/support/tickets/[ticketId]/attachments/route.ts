import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { withAuth } from '@/lib/api-auth';
import { canAccessSupportTicket } from '@/lib/support-access';
import { uploadToCloudinary } from '@/lib/cloudinary';

const MAX_FILE_BYTES = 8 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

export async function POST(request: NextRequest, { params }: { params: Promise<{ ticketId: string }> }) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const { ticketId } = await params;
  const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId }, select: { id: true, requesterId: true, assignedToId: true } });
  if (!ticket) return NextResponse.json({ error: 'Support request not found' }, { status: 404 });
  if (!canAccessSupportTicket(auth.user, ticket)) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
  const formData = await request.formData();
  const file = formData.get('file');
  if (!(file instanceof File)) return NextResponse.json({ error: 'Choose a file to attach.' }, { status: 400 });
  if (file.size > MAX_FILE_BYTES) return NextResponse.json({ error: 'Attachments must be 8 MB or smaller.' }, { status: 413 });
  if (!ALLOWED_TYPES.has(file.type)) return NextResponse.json({ error: 'Only PDF, JPG, PNG and WebP files are supported.' }, { status: 415 });
  if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    return NextResponse.json({ error: 'Secure file storage is not configured for support attachments yet.' }, { status: 503 });
  }
  try {
    const resourceType = file.type === 'application/pdf' ? 'raw' : 'image';
    const upload = await uploadToCloudinary(file, `propati/support/${ticketId}`, resourceType);
    const attachment = await prisma.supportAttachment.create({ data: { ticketId, uploaderId: auth.user.id, fileName: file.name, mimeType: file.type, sizeBytes: file.size, url: upload.url, publicId: upload.publicId, resourceType } });
    return NextResponse.json({ success: true, data: attachment }, { status: 201 });
  } catch (error) {
    console.error('Support attachment upload failed:', error);
    return NextResponse.json({ error: 'The attachment could not be uploaded. Try again or continue without it.' }, { status: 500 });
  }
}
