import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { deleteFromCloudinary, uploadToCloudinary } from '@/lib/cloudinary';
import { prisma } from '@/lib/prisma';
import {
  normalizeAgentOnboardingDetails,
  type AgentOnboardingDetails,
} from '@/lib/onboarding/agent-details';

const MAX_PHOTO_SIZE = 8 * 1024 * 1024;
const ACCEPTED_PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

async function previousPhotoId(userId: string) {
  const profile = await prisma.agentProfile.findUnique({
    where: { userId },
    select: { onboardingDetails: true },
  });
  const details = normalizeAgentOnboardingDetails(profile?.onboardingDetails);
  return details.profile.photoPublicId || undefined;
}

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request, ['agent']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json(
        { success: false, error: 'Choose a profile photograph to upload.' },
        { status: 400 },
      );
    }
    if (!ACCEPTED_PHOTO_TYPES.has(file.type)) {
      return NextResponse.json(
        { success: false, error: 'Use a JPG, PNG or WebP image.' },
        { status: 400 },
      );
    }
    if (file.size > MAX_PHOTO_SIZE) {
      return NextResponse.json(
        { success: false, error: 'The image must be smaller than 8 MB.' },
        { status: 400 },
      );
    }

    const oldPublicId = await previousPhotoId(user.id);
    const upload = await uploadToCloudinary(file, `propati/agents/${user.id}/profile`, 'image');
    const profile = await prisma.agentProfile.findUnique({
      where: { userId: user.id },
      select: { onboardingDetails: true },
    });
    const details = normalizeAgentOnboardingDetails(profile?.onboardingDetails) as AgentOnboardingDetails;
    details.profile.photoPublicId = upload.publicId;

    await prisma.$transaction([
      prisma.agentProfile.upsert({
        where: { userId: user.id },
        create: {
          userId: user.id,
          onboardingDetails: details as never,
        },
        update: { onboardingDetails: details as never },
      }),
      prisma.user.update({
        where: { id: user.id },
        data: { avatarUrl: upload.url },
      }),
    ]);

    if (oldPublicId && oldPublicId !== upload.publicId) {
      await deleteFromCloudinary(oldPublicId).catch((error) => {
        console.error('Old agent profile photo cleanup failed:', error);
      });
    }

    return NextResponse.json({
      success: true,
      data: { url: upload.url, publicId: upload.publicId },
    });
  } catch (error) {
    console.error('Agent profile photo upload error:', error);
    return NextResponse.json(
      { success: false, error: 'The profile photograph could not be uploaded.' },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  const authResult = await withAuth(request, ['agent']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const publicId = await previousPhotoId(user.id);
    const profile = await prisma.agentProfile.findUnique({
      where: { userId: user.id },
      select: { onboardingDetails: true },
    });
    const details = normalizeAgentOnboardingDetails(profile?.onboardingDetails) as AgentOnboardingDetails;
    details.profile.photoPublicId = '';

    await prisma.$transaction([
      prisma.agentProfile.update({
        where: { userId: user.id },
        data: { onboardingDetails: details as never },
      }),
      prisma.user.update({
        where: { id: user.id },
        data: { avatarUrl: null },
      }),
    ]);

    if (publicId) {
      await deleteFromCloudinary(publicId).catch((error) => {
        console.error('Agent profile photo cleanup failed:', error);
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Agent profile photo delete error:', error);
    return NextResponse.json(
      { success: false, error: 'The profile photograph could not be removed.' },
      { status: 500 },
    );
  }
}

