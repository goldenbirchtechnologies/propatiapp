import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { estateListingIds, loadAgentEstate } from '@/lib/agent-workspace';
import { uploadToCloudinary } from '@/lib/cloudinary';
import { prisma } from '@/lib/prisma';

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request, ['agent']);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;

  const estate = await loadAgentEstate(auth.user.id, id);
  if (!estate) return NextResponse.json({ error: 'This property is not assigned to you' }, { status: 403 });
  if (!estate.permissions.can('manage_documents')) {
    return NextResponse.json({ error: 'Your mandate does not include uploading documents' }, { status: 403 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const type = (formData.get('type') as string | null) ?? 'other';
    const listingId = (formData.get('listingId') as string | null) ?? null;

    if (!file) return NextResponse.json({ error: 'A file is required' }, { status: 400 });
    if (!['agreement', 'receipt', 'verification', 'other'].includes(type)) {
      return NextResponse.json({ error: 'Invalid document type' }, { status: 400 });
    }
    if (!listingId || !estateListingIds(estate).includes(listingId)) {
      return NextResponse.json({ error: 'A listing on this estate is required' }, { status: 400 });
    }

    const folder = `propati/documents/estates/${estate.id}/${type}`;
    const resourceType = file.type === 'application/pdf' ? 'raw' : 'image';
    const { url } = await uploadToCloudinary(file, folder, resourceType);

    const document = await prisma.document.create({
      data: {
        listingId,
        uploadedById: auth.user.id,
        type,
        version: 1,
        url,
        name: file.name,
        mimeType: file.type,
        sizeBytes: BigInt(file.size),
        accessControl: 'private',
      },
      select: { id: true, name: true, type: true, url: true },
    });

    return NextResponse.json({ success: true, document }, { status: 201 });
  } catch (error) {
    console.error('Agent estate document upload error:', error);
    return NextResponse.json({ error: 'Could not upload the document' }, { status: 500 });
  }
}
