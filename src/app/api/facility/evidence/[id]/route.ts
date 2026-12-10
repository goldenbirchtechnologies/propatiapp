import { NextRequest, NextResponse } from 'next/server';
import { cloudinary } from '@/lib/cloudinary';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { canViewMaintenanceTicket } from '@/lib/facility/tickets';

type Params = { params: Promise<{ id: string }> };

const formatByMime: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf',
};

export async function GET(request: NextRequest, { params }: Params) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    const evidence = await prisma.facilityEvidence.findUnique({
      where: { id }, include: {
        ticket: { select: { id: true, tenantId: true, raisedBy: true, assignedTo: true, listingId: true, spaceId: true, unitId: true, orgId: true } },
        incident: { select: { tenantId: true } },
      },
    });
    if (!evidence || evidence.deletedAt) return NextResponse.json({ error: 'File not found' }, { status: 404 });
    const allowed = evidence.ownerId === auth.user.id || auth.user.role === 'admin' ||
      (!!evidence.ticket && await canViewMaintenanceTicket(auth.user, evidence.ticket)) ||
      (evidence.incident?.tenantId === auth.user.id);
    if (!allowed) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
      return NextResponse.json({ error: 'Secure file access is temporarily unavailable' }, { status: 503 });
    }
    const format = formatByMime[evidence.mimeType];
    if (!format) return NextResponse.json({ error: 'File type unavailable' }, { status: 415 });
    const url = cloudinary.utils.private_download_url(evidence.publicId, format, {
      resource_type: evidence.resourceType,
      type: 'authenticated',
      expires_at: Math.floor(Date.now() / 1000) + 300,
    });
    return NextResponse.redirect(url, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('[GET facility evidence] failed', error);
    return NextResponse.json({ error: 'File is temporarily unavailable' }, { status: 503 });
  }
}

export async function DELETE(request: NextRequest, { params }: Params) {
  const auth = await withAuth(request, ['tenant']);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    const evidence = await prisma.facilityEvidence.findUnique({ where: { id } });
    if (!evidence) return NextResponse.json({ error: 'File not found' }, { status: 404 });
    if (evidence.ownerId !== auth.user.id || evidence.ticketId || evidence.incidentId || evidence.deletedAt) {
      return NextResponse.json({ error: 'Only your unattached uploads can be removed' }, { status: 403 });
    }
    if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
      return NextResponse.json({ error: 'Secure file access is temporarily unavailable' }, { status: 503 });
    }
    const marked = await prisma.facilityEvidence.updateMany({
      where: { id, ownerId: auth.user.id, ticketId: null, incidentId: null, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    if (marked.count !== 1) return NextResponse.json({ error: 'File is already attached to a report' }, { status: 409 });
    try {
      await cloudinary.uploader.destroy(evidence.publicId, { resource_type: evidence.resourceType, type: 'authenticated' });
      await prisma.facilityEvidence.delete({ where: { id } });
    } catch (error) {
      // The tombstone prevents use; a later upload retries cloud cleanup.
      console.error('[DELETE facility evidence] storage cleanup pending', error);
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[DELETE facility evidence] failed', error);
    return NextResponse.json({ error: 'File could not be removed' }, { status: 503 });
  }
}
