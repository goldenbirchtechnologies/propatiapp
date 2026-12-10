import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { canViewMaintenanceTicket } from '@/lib/facility/tickets';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  const { id } = await params;

  try {
    const ticket = await prisma.maintenanceTicket.findUnique({
      where: { id },
      include: {
        listing: { select: { id: true, title: true, address: true, area: true, state: true } },
        space: { select: { id: true, identifier: true, property: { select: { id: true, name: true, address: true } } } },
        unit: { select: { id: true, unitNumber: true } },
        tenant: { select: { id: true, fullName: true, email: true, avatarUrl: true } },
        raisedByUser: { select: { id: true, fullName: true } },
        assignedToUser: { select: { id: true, fullName: true, avatarUrl: true } },
        org: { select: { id: true, name: true } },
        evidence: { where: { deletedAt: null }, select: { id: true, fileName: true, mimeType: true, sizeBytes: true, createdAt: true } },
      },
    });

    if (!ticket) {
      return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });
    }

    if (!await canViewMaintenanceTicket(user, ticket)) {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    return NextResponse.json({ success: true, data: ticket }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('[GET /api/maintenance/[id]] failed', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
