import { NextRequest, NextResponse } from 'next/server';
import { cloudinary } from '@/lib/cloudinary';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';

const MAX_BYTES = 10 * 1024 * 1024;
const MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const;

async function cleanAbandonedUploads(ownerId: string) {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const abandoned = await prisma.facilityEvidence.findMany({
    where: {
      ownerId, ticketId: null, incidentId: null,
      OR: [{ deletedAt: { not: null } }, { createdAt: { lt: cutoff } }],
    },
    orderBy: { createdAt: 'asc' }, take: 20,
  });
  for (const item of abandoned) {
    const marked = await prisma.facilityEvidence.updateMany({
      where: { id: item.id, ownerId, ticketId: null, incidentId: null },
      data: { deletedAt: item.deletedAt ?? new Date() },
    });
    if (!marked.count) continue;
    try {
      await cloudinary.uploader.destroy(item.publicId, { resource_type: item.resourceType, type: 'authenticated' });
      await prisma.facilityEvidence.delete({ where: { id: item.id } });
    } catch (error) {
      console.error('[facility evidence cleanup] failed', error);
    }
  }
}

function matchesSignature(bytes: Buffer, mimeType: string) {
  if (mimeType === 'image/jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mimeType === 'image/png') return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (mimeType === 'image/webp') return bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  if (mimeType === 'application/pdf') return bytes.toString('ascii', 0, 5) === '%PDF-';
  return false;
}

export async function POST(request: NextRequest) {
  const auth = await withAuth(request, ['tenant']);
  if (auth instanceof NextResponse) return auth;
  if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    return NextResponse.json({ error: 'Secure file uploads are not available yet. You can submit a text report.' }, { status: 503 });
  }
  try {
    const form = await request.formData();
    const file = form.get('file');
    const kind = form.get('kind');
    if (kind !== 'maintenance' && kind !== 'incident') return NextResponse.json({ error: 'Invalid evidence type' }, { status: 400 });
    if (!(file instanceof File) || !file.size) return NextResponse.json({ error: 'Choose a file to upload' }, { status: 400 });
    if (file.size > MAX_BYTES) return NextResponse.json({ error: 'Files must be 10 MB or smaller' }, { status: 413 });
    if (!MIME_TYPES.includes(file.type as typeof MIME_TYPES[number])) {
      return NextResponse.json({ error: 'Only JPG, PNG, WebP and PDF files are supported' }, { status: 415 });
    }
    await cleanAbandonedUploads(auth.user.id);
    const unboundCount = await prisma.facilityEvidence.count({
      where: { ownerId: auth.user.id, ticketId: null, incidentId: null, deletedAt: null },
    });
    if (unboundCount >= 20) return NextResponse.json({ error: 'Remove unused uploads before adding more files' }, { status: 429 });

    const bytes = Buffer.from(await file.arrayBuffer());
    if (!matchesSignature(bytes, file.type)) return NextResponse.json({ error: 'File contents do not match the selected type' }, { status: 415 });
    const resourceType = file.type === 'application/pdf' ? 'raw' : 'image';
    const upload = await cloudinary.uploader.upload(`data:${file.type};base64,${bytes.toString('base64')}`, {
      folder: `propati/facility/${auth.user.id}/${kind}`,
      resource_type: resourceType,
      type: 'authenticated',
      overwrite: false,
      tags: ['propati', 'facility', kind],
    });
    try {
      const evidence = await prisma.facilityEvidence.create({ data: {
        ownerId: auth.user.id, kind, publicId: upload.public_id,
        resourceType, mimeType: file.type, fileName: file.name.slice(0, 255), sizeBytes: file.size,
      } });
      return NextResponse.json({ evidence: {
        id: evidence.id, name: evidence.fileName, mimeType: evidence.mimeType, sizeBytes: evidence.sizeBytes,
      } }, { status: 201 });
    } catch (error) {
      await cloudinary.uploader.destroy(upload.public_id, { resource_type: resourceType, type: 'authenticated' }).catch(() => undefined);
      throw error;
    }
  } catch (error) {
    console.error('[POST facility evidence] failed', error);
    return NextResponse.json({ error: 'The file could not be uploaded. Please try again.' }, { status: 503 });
  }
}
