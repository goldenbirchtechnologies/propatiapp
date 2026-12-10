import { NextRequest, NextResponse } from 'next/server';
import { cloudinary } from '@/lib/cloudinary';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { getTenantFacilityLocations } from '@/lib/facility/access';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request, ['tenant', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    const profile = await prisma.facilitySafetyProfile.findUnique({ where: { propertyId: id } });
    if (!profile?.verifiedAt || !profile.mapApprovedAt || !profile.mapPublicId || profile.mapApprovedAt > new Date()) {
      return NextResponse.json({ error: 'Approved map not found' }, { status: 404 });
    }
    if (auth.user.role === 'tenant') {
      const locations = await getTenantFacilityLocations(auth.user.id);
      if (!locations.some((location) => location.propertyId === id)) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }
    if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
      return NextResponse.json({ error: 'Secure map access is temporarily unavailable' }, { status: 503 });
    }
    const url = cloudinary.utils.private_download_url(profile.mapPublicId, 'pdf', {
      resource_type: 'raw', type: 'authenticated', expires_at: Math.floor(Date.now() / 1000) + 300,
    });
    return NextResponse.redirect(url, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('[GET facility map] failed', error);
    return NextResponse.json({ error: 'Map temporarily unavailable' }, { status: 503 });
  }
}
