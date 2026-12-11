import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { getOrgPropertyAccess } from '@/lib/org-property-access';
import { prisma } from '@/lib/prisma';

type Context = { params: Promise<{ id: string; listingId: string }> };
const addSchema = z.object({ url: z.string().min(1).max(2048), publicId: z.string().max(240).optional() });
const coverSchema = z.object({ imageId: z.string().min(1) });

async function scope(request: NextRequest, context: Context) {
  const auth = await withAuth(request, ['estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const { id, listingId } = await context.params;
  const access = await getOrgPropertyAccess(auth.user, id, 'manage');
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const listing = await prisma.listing.findFirst({ where: { id: listingId, orgListings: { some: { orgId: id } }, unit: { organizationId: id } }, select: { id: true, unitId: true, unit: { select: { buildingId: true, unitNumber: true } }, status: true } });
  return listing?.unitId ? { listing, orgId: id, actorId: auth.user.id } : NextResponse.json({ error: 'Unit listing not found.' }, { status: 404 });
}
function validUpload(url: string, publicId: string | undefined, orgId: string) {
  const localPrefix = `/uploads/estate-manager/${orgId}/buildings/`;
  if (url.startsWith(localPrefix) && /^[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(url.slice(localPrefix.length))) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname === 'res.cloudinary.com'
      && !!publicId?.startsWith(`propati/estate-manager/${orgId}/buildings/`) && parsed.pathname.includes(publicId);
  } catch { return false; }
}

export async function POST(request: NextRequest, context: Context) {
  const access = await scope(request, context);
  if (access instanceof NextResponse) return access;
  const parsed = addSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !validUpload(parsed.data.url, parsed.data.publicId, access.orgId)) return NextResponse.json({ error: 'Choose an image uploaded by this organisation.' }, { status: 400 });
  const image = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM listings WHERE id = ${access.listing.id} FOR UPDATE`;
    const count = await tx.listingImage.count({ where: { listingId: access.listing.id } });
    if (count >= 20) return null;
    const duplicate = await tx.listingImage.findFirst({ where: { listingId: access.listing.id, OR: [{ url: parsed.data.url }, ...(parsed.data.publicId ? [{ publicId: parsed.data.publicId }] : [])] }, select: { id: true } });
    if (duplicate) return null;
    const created = await tx.listingImage.create({ data: { listingId: access.listing.id, url: parsed.data.url, publicId: parsed.data.publicId || null, isCover: count === 0, sortOrder: count } });
    if (access.listing.unit?.buildingId) await tx.buildingActivity.create({ data: { buildingId: access.listing.unit.buildingId, actorId: access.actorId, action: 'unit.listing.photo.added', summary: `A listing photograph was added for Unit ${access.listing.unit.unitNumber}.`, metadata: { unitId: access.listing.unitId, listingId: access.listing.id, imageId: created.id } } });
    return created;
  });
  return image ? NextResponse.json({ success: true, data: image }, { status: 201 }) : NextResponse.json({ error: 'Image already attached or the 20 image limit has been reached.' }, { status: 409 });
}

export async function PATCH(request: NextRequest, context: Context) {
  const access = await scope(request, context);
  if (access instanceof NextResponse) return access;
  const parsed = coverSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Choose a listing image.' }, { status: 400 });
  const image = await prisma.listingImage.findFirst({ where: { id: parsed.data.imageId, listingId: access.listing.id }, select: { id: true } });
  if (!image) return NextResponse.json({ error: 'Listing image not found.' }, { status: 404 });
  await prisma.$transaction(async (tx) => {
    await tx.listingImage.updateMany({ where: { listingId: access.listing.id }, data: { isCover: false } });
    await tx.listingImage.update({ where: { id: image.id }, data: { isCover: true } });
  });
  return NextResponse.json({ success: true });
}

export async function DELETE(request: NextRequest, context: Context) {
  const access = await scope(request, context);
  if (access instanceof NextResponse) return access;
  const imageId = request.nextUrl.searchParams.get('imageId');
  if (!imageId) return NextResponse.json({ error: 'Choose a listing image.' }, { status: 400 });
  const image = await prisma.listingImage.findFirst({ where: { id: imageId, listingId: access.listing.id }, select: { id: true, isCover: true } });
  if (!image) return NextResponse.json({ error: 'Listing image not found.' }, { status: 404 });
  const count = await prisma.listingImage.count({ where: { listingId: access.listing.id } });
  if (access.listing.status === 'active' && count <= 1) return NextResponse.json({ error: 'A published listing needs at least one photograph.' }, { status: 409 });
  await prisma.$transaction(async (tx) => {
    await tx.listingImage.delete({ where: { id: image.id } });
    if (image.isCover) {
      const first = await tx.listingImage.findFirst({ where: { listingId: access.listing.id }, orderBy: { sortOrder: 'asc' }, select: { id: true } });
      if (first) await tx.listingImage.update({ where: { id: first.id }, data: { isCover: true } });
    }
    if (access.listing.unit?.buildingId) await tx.buildingActivity.create({ data: { buildingId: access.listing.unit.buildingId, actorId: access.actorId, action: 'unit.listing.photo.removed', summary: `A listing photograph was removed for Unit ${access.listing.unit.unitNumber}.`, metadata: { unitId: access.listing.unitId, listingId: access.listing.id, imageId } } });
  });
  return NextResponse.json({ success: true });
}
