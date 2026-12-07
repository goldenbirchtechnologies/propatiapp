import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { deleteFromCloudinary, uploadToCloudinary } from '@/lib/cloudinary';
import { prisma } from '@/lib/prisma';

const MAX_LOGO_SIZE = 5 * 1024 * 1024;
const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

async function canEdit(orgId: string, userId: string) {
  const org = await prisma.organisation.findUnique({ where: { id: orgId }, select: { ownerId: true, logoPublicId: true } });
  if (!org) return null;
  if (org.ownerId === userId) return org;
  const membership = await prisma.orgMember.findUnique({
    where: { orgId_userId: { orgId, userId } },
    select: { role: true, status: true },
  });
  return membership?.status === 'active' && membership.role === 'manager' ? org : null;
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authResult = await withAuth(request, ['estate_manager']);
  if (authResult instanceof NextResponse) return authResult;
  const { id } = await params;

  try {
    const org = await canEdit(id, authResult.user.id);
    if (!org) return NextResponse.json({ success: false, error: 'You cannot edit this organization.' }, { status: 403 });
    const file = (await request.formData()).get('file');
    if (!(file instanceof File)) return NextResponse.json({ success: false, error: 'Choose a logo to upload.' }, { status: 400 });
    if (!ACCEPTED_TYPES.has(file.type)) return NextResponse.json({ success: false, error: 'Use a JPG, PNG or WebP image.' }, { status: 400 });
    if (file.size > MAX_LOGO_SIZE) return NextResponse.json({ success: false, error: 'The logo must be smaller than 5 MB.' }, { status: 400 });

    const upload = await uploadToCloudinary(file, `propati/organisations/${id}/logo`, 'image');
    await prisma.organisation.update({ where: { id }, data: { logoUrl: upload.url, logoPublicId: upload.publicId } });
    if (org.logoPublicId && org.logoPublicId !== upload.publicId) await deleteFromCloudinary(org.logoPublicId).catch(() => undefined);
    return NextResponse.json({ success: true, data: { logoUrl: upload.url, logoPublicId: upload.publicId } });
  } catch (error) {
    console.error('Organization logo upload error:', error);
    return NextResponse.json({ success: false, error: 'The organization logo could not be uploaded.' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authResult = await withAuth(request, ['estate_manager']);
  if (authResult instanceof NextResponse) return authResult;
  const { id } = await params;
  try {
    const org = await canEdit(id, authResult.user.id);
    if (!org) return NextResponse.json({ success: false, error: 'You cannot edit this organization.' }, { status: 403 });
    await prisma.organisation.update({ where: { id }, data: { logoUrl: null, logoPublicId: null } });
    if (org.logoPublicId) await deleteFromCloudinary(org.logoPublicId).catch(() => undefined);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Organization logo delete error:', error);
    return NextResponse.json({ success: false, error: 'The organization logo could not be removed.' }, { status: 500 });
  }
}
