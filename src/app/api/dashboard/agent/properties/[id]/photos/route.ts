import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { loadAgentEstate } from '@/lib/agent-workspace';
import { uploadToCloudinary } from '@/lib/cloudinary';
import { prisma } from '@/lib/prisma';

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authResult = await withAuth(request, ['agent']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  const { id } = await params;

  const estate = await loadAgentEstate(user.id, id);
  if (!estate) {
    return NextResponse.json({ error: 'This property is not assigned to you' }, { status: 403 });
  }

  const canManageMedia = estate.permissions.can('manage_documents')
    || estate.permissions.can('edit_property')
    || estate.permissions.can('edit_listings');
  if (!canManageMedia) {
    return NextResponse.json({ error: 'Your mandate does not include marketing media updates' }, { status: 403 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'A photo is required' }, { status: 400 });
    }
    if (!file.type.startsWith('image/')) {
      return NextResponse.json({ error: 'Only image files can be uploaded as property photos' }, { status: 400 });
    }

    const setCover = formData.get('setCover') === 'true';
    const result = await uploadToCloudinary(file, `propati/agent-properties/${id}`, 'image');

    if (estate.kind === 'property' && estate.propertyId) {
      const photo = await prisma.$transaction(async (tx) => {
        if (setCover) {
          await tx.propertyPhoto.updateMany({
            where: { propertyId: estate.propertyId as string },
            data: { isCover: false },
          });
        }
        return tx.propertyPhoto.create({
          data: {
            propertyId: estate.propertyId as string,
            url: result.url,
            publicId: result.publicId,
            isCover: setCover,
            sortOrder: 0,
          },
        });
      });
      return NextResponse.json({ success: true, photo }, { status: 201 });
    }

    if (!estate.listingId) {
      return NextResponse.json({ error: 'No marketplace listing is available for this estate photo' }, { status: 400 });
    }

    const image = await prisma.$transaction(async (tx) => {
      if (setCover) {
        await tx.listingImage.updateMany({
          where: { listingId: estate.listingId as string },
          data: { isCover: false },
        });
      }
      return tx.listingImage.create({
        data: {
          listingId: estate.listingId as string,
          url: result.url,
          publicId: result.publicId,
          isCover: setCover,
          sortOrder: 0,
        },
      });
    });
    return NextResponse.json({ success: true, image }, { status: 201 });
  } catch (error) {
    console.error('Agent property photo upload error:', error);
    return NextResponse.json({ error: 'Could not upload the property photo' }, { status: 500 });
  }
}
