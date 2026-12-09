import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { getOrgPropertyAccess } from '@/lib/org-property-access';
import { prisma } from '@/lib/prisma';
const schema = z.object({ url: z.string().min(1).max(2048), publicId: z.string().max(240).optional() });
const updateSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('cover'), imageId: z.string().min(1) }),
  z.object({ action: z.literal('reorder'), imageIds: z.array(z.string().min(1)).min(1).max(20).refine((ids) => new Set(ids).size === ids.length) }),
]);

type RouteContext = { params: Promise<{ id: string; unitId: string }> };

async function manageAccess(request: NextRequest, context: RouteContext) {
  const auth = await withAuth(request, ['estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const { id, unitId } = await context.params;
  const access = await getOrgPropertyAccess(auth.user, id, 'manage');
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const unit = await prisma.unit.findFirst({ where: { id: unitId, organizationId: id }, select: { id: true } });
  return unit ? { unitId } : NextResponse.json({ error: 'Unit not found.' }, { status: 404 });
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const access = await manageAccess(request, context);
  if (access instanceof NextResponse) return access;
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid photo update.' }, { status: 400 });
  const { unitId } = access;
  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM units WHERE id = ${unitId} FOR UPDATE`;
      const images = await tx.unitImage.findMany({ where: { unitId }, orderBy: { sortOrder: 'asc' } });
      const input = parsed.data;
      if (input.action === 'cover') {
        if (!images.some((image) => image.id === input.imageId)) return NextResponse.json({ error: 'Photo not found in this unit.' }, { status: 404 });
        await tx.unitImage.updateMany({ where: { unitId }, data: { isCover: false } });
        await tx.unitImage.update({ where: { id: input.imageId }, data: { isCover: true } });
      } else {
        if (images.length !== input.imageIds.length || input.imageIds.some((imageId) => !images.some((image) => image.id === imageId))) {
          return NextResponse.json({ error: 'The gallery changed. Refresh and try reordering again.' }, { status: 409 });
        }
        for (const [sortOrder, imageId] of input.imageIds.entries()) await tx.unitImage.update({ where: { id: imageId }, data: { sortOrder } });
      }
      return NextResponse.json({ success: true });
    });
  } catch (error) {
    console.error('Unit photo update error:', error);
    return NextResponse.json({ error: 'Could not update photos.' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const access = await manageAccess(request, context);
  if (access instanceof NextResponse) return access;
  const imageId = request.nextUrl.searchParams.get('imageId');
  if (!imageId) return NextResponse.json({ error: 'Choose a photo to remove.' }, { status: 400 });
  const { unitId } = access;
  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM units WHERE id = ${unitId} FOR UPDATE`;
      const image = await tx.unitImage.findFirst({ where: { id: imageId, unitId } });
      if (!image) return NextResponse.json({ error: 'Photo not found in this unit.' }, { status: 404 });
      // Listing photos are independent copies; keep their underlying asset intact.
      await tx.unitImage.delete({ where: { id: imageId } });
      const remaining = await tx.unitImage.findMany({ where: { unitId }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] });
      for (const [sortOrder, photo] of remaining.entries()) {
        await tx.unitImage.update({ where: { id: photo.id }, data: { sortOrder, ...(image.isCover ? { isCover: sortOrder === 0 } : {}) } });
      }
      return NextResponse.json({ success: true });
    });
  } catch (error) {
    console.error('Unit photo removal error:', error);
    return NextResponse.json({ error: 'Could not remove this photo.' }, { status: 500 });
  }
}
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string; unitId: string }> }) {
  const auth = await withAuth(request, ['estate_manager', 'admin']); if (auth instanceof NextResponse) return auth;
  const { id, unitId } = await params; const access = await getOrgPropertyAccess(auth.user, id, 'manage'); if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid photo metadata.' }, { status: 400 });
  const { url, publicId } = parsed.data;
  const localPrefix = `/uploads/estate-manager/${id}/buildings/`;
  const local = url.startsWith(localPrefix) && /^[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(url.slice(localPrefix.length));
  let cloud = false;
  try { const parsedUrl = new URL(url); cloud = parsedUrl.protocol === 'https:' && parsedUrl.hostname === 'res.cloudinary.com' && !!publicId?.startsWith(`propati/estate-manager/${id}/buildings/`) && parsedUrl.pathname.includes(publicId); } catch { /* local file path */ }
  if (!local && !cloud) return NextResponse.json({ error: 'Photo must come from this organisation’s upload.' }, { status: 400 });
  const unit = await prisma.unit.findFirst({ where: { id: unitId, organizationId: id }, select: { id: true } });
  if (!unit) return NextResponse.json({ error: 'Unit not found.' }, { status: 404 });
  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM units WHERE id = ${unitId} FOR UPDATE`;
      const count = await tx.unitImage.count({ where: { unitId } });
      if (count >= 20) return NextResponse.json({ error: 'A unit can have at most 20 photos.' }, { status: 400 });
      const image = await tx.unitImage.create({ data: { unitId, url, publicId, isCover: count === 0, sortOrder: count } });
      return NextResponse.json({ success: true, data: image }, { status: 201 });
    });
  } catch (error) {
    console.error('Unit photo attachment error:', error);
    return NextResponse.json({ error: 'Could not attach this photo.' }, { status: 500 });
  }
}
