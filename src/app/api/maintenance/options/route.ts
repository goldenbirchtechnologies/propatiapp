import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { maintenanceOrgScopes, orgMaintenanceListingScope } from '@/lib/facility/org-access';
import { canManageMaintenanceTicket, canViewMaintenanceTicket } from '@/lib/facility/tickets';
import { getMaintenanceStaffRecipientIds } from '@/lib/facility/notifications';

export async function GET(request: NextRequest) {
  const auth = await withAuth(request, ['estate_manager']);
  if (auth instanceof NextResponse) return auth;

  try {
    const ticketId = request.nextUrl.searchParams.get('ticketId');
    if (ticketId) {
      const ticket = await prisma.maintenanceTicket.findUnique({
        where: { id: ticketId },
        select: { id: true, orgId: true, listingId: true, spaceId: true, unitId: true, tenantId: true, raisedBy: true, assignedTo: true },
      });
      if (!ticket) return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });
      if (!await canViewMaintenanceTicket(auth.user, ticket)) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
      if (!await canManageMaintenanceTicket(auth.user, ticket, 'assign')) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
      const staffIds = ticket.orgId ? await getMaintenanceStaffRecipientIds(ticket) : [];
      const staff = staffIds.length ? await prisma.user.findMany({
        where: { id: { in: staffIds } },
        select: { id: true, fullName: true },
        orderBy: { fullName: 'asc' },
      }) : [];
      return NextResponse.json({ success: true, data: { assignees: staff } }, { headers: { 'Cache-Control': 'private, no-store' } });
    }

    const scopes = await maintenanceOrgScopes(auth.user.id, 'create');
    const OR = scopes.flatMap(({ orgId, scope }) => {
      if (!scope) return [];
      if (scope.all) return [{ orgId }];
      return scope.listingIds.length ? [{ orgId, listingId: { in: scope.listingIds } }] : [];
    });
    const links = OR.length ? await prisma.orgListing.findMany({
      where: { OR },
      select: { orgId: true, listing: { select: { id: true, title: true, address: true, area: true } } },
    }) : [];
    const properties = [...new Map(links.map(({ orgId, listing }) => [listing.id, { ...listing, orgId }])).values()]
      .sort((a, b) => a.title.localeCompare(b.title));
    const organisations = scopes.length ? await prisma.organisation.findMany({ where: { id: { in: scopes.map(({ orgId }) => orgId) } }, select: { id: true, name: true, maintenanceApprovalThreshold: true }, orderBy: { name: 'asc' } }) : [];

    return NextResponse.json({ success: true, data: { properties, organisations } }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('[GET /api/maintenance/options] failed', error);
    return NextResponse.json({ error: 'Maintenance options are temporarily unavailable' }, { status: 503 });
  }
}
