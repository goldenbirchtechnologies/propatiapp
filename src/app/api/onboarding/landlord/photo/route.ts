import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { uploadToCloudinary } from '@/lib/cloudinary';
import { prisma } from '@/lib/prisma';

const MAX_PHOTO_SIZE = 8 * 1024 * 1024;
const ACCEPTED_PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request, ['landlord']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof File) || !file.size) {
      return NextResponse.json(
        { success: false, error: 'Choose a profile photograph to upload.' },
        { status: 400 }
      );
    }
    if (!ACCEPTED_PHOTO_TYPES.has(file.type)) {
      return NextResponse.json(
        { success: false, error: 'Use a JPG, PNG or WebP image.' },
        { status: 400 }
      );
    }
    if (file.size > MAX_PHOTO_SIZE) {
      return NextResponse.json(
        { success: false, error: 'The image must be smaller than 8 MB.' },
        { status: 400 }
      );
    }

    const upload = await uploadToCloudinary(file, `propati/landlords/${user.id}/profile`, 'image');
    await prisma.user.update({ where: { id: user.id }, data: { avatarUrl: upload.url } });
    return NextResponse.json({
      success: true,
      data: { url: upload.url, publicId: upload.publicId },
    });
  } catch (error) {
    console.error('Landlord profile photo upload error:', error);
    return NextResponse.json(
      { success: false, error: 'The profile photograph could not be uploaded.' },
      { status: 500 }
    );
  }
}
