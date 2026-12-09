import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { getOrgPropertyAccess } from '@/lib/org-property-access';
import { prisma } from '@/lib/prisma';
const schema = z.object({ url: z.string().min(1).max(2048), publicId: z.string().max(240).optional() });
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string; unitId: string }> }) {
  const auth = await withAuth(request, ['estate_manager', 'admin']); if (auth instanceof NextResponse) return auth;
  const { id, unitId } = await params; const access = await getOrgPropertyAccess(auth.user, id, 'manage'); if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Invalid photo metadata.' }, { status: 400 });
  const { url, publicId } = parsed.data;
  const localPrefix = `/uploads/estate-manager/${id}/buildings/`;
  const local = url.startsWith(localPrefix) && /^[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(url.slice(localPrefix.length));
  let cloud = false;
  try { const parsedUrl = new URL(url); cloud = parsedUrl.protocol === 'https:' && parsedUrl.hostname === 'res.cloudinary.com' && !!publicId?.startsWith(`propati/estate-manager/${id}/buildings/`) && parsedUrl.pathname.includes(publicId); } catch { /* local file path */ }
  if (!local && !cloud) return NextResponse.json({ error: 'Photo must come from this organisation’s upload.' }, { status: 400 });
  const unit = await prisma.unit.findFirst({ where: { id: unitId, organizationId: id }, select: { id: true, _count: { select: { images: true } } } });
  if (!unit) return NextResponse.json({ error: 'Unit not found.' }, { status: 404 });
  if (unit._count.images >= 20) return NextResponse.json({ error: 'A unit can have at most 20 photos.' }, { status: 400 });
  const image = await prisma.unitImage.create({ data: { unitId, url, publicId, isCover: unit._count.images === 0, sortOrder: unit._count.images } });
  return NextResponse.json({ success: true, data: image }, { status: 201 });
}
