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
    const document = await prisma.facilityDocument.findUnique({ where: { id } });
    if (!document || !document.approvedAt || document.approvedAt > new Date() || !document.publicId) {
      return NextResponse.json({ error: 'Approved document not found' }, { status: 404 });
    }
    if (auth.user.role === 'tenant') {
      const locations = await getTenantFacilityLocations(auth.user.id);
      if (!locations.some((location) => location.propertyId === document.propertyId)) {
        return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
      }
    }
    if (document.mimeType !== 'application/pdf') return NextResponse.json({ error: 'Document format unavailable' }, { status: 415 });
    if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
      return NextResponse.json({ error: 'Secure document access is temporarily unavailable' }, { status: 503 });
    }
    const url = cloudinary.utils.private_download_url(document.publicId, 'pdf', {
      resource_type: 'raw', type: 'authenticated', expires_at: Math.floor(Date.now() / 1000) + 300,
    });
    return NextResponse.redirect(url, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('[GET facility document] failed', error);
    return NextResponse.json({ error: 'Document temporarily unavailable' }, { status: 503 });
  }
}
