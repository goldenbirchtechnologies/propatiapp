import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { requirePlan } from '@/lib/entitlements';
import { prisma } from '@/lib/prisma';
import { getTicketSlaState } from '@/lib/facility/maintenance';
import { estateManagerMaintenanceWhere } from '@/lib/facility/org-access';
import { maintenanceTicketFilters, tenantTicketWhere, ticketListInclude, ticketOrderBy } from '@/lib/facility/ticket-list';

function cell(value: unknown) {
  const text = String(value ?? '');
  const safe = /^[=+@-]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export async function GET(request: NextRequest) {
  const auth = await withAuth(request, ['tenant', 'estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  if (auth.user.role === 'estate_manager') {
    const denied = await requirePlan(auth.user.id, 'ESTATE_STARTER');
    if (denied) return denied;
  }
  const scope = auth.user.role === 'estate_manager'
    ? await estateManagerMaintenanceWhere(auth.user.id)
    : auth.user.role === 'tenant'
      ? { tenantId: auth.user.id }
      : {};
  const filters = auth.user.role === 'tenant'
    ? tenantTicketWhere(auth.user.id, request.nextUrl.searchParams)
    : { AND: [scope, maintenanceTicketFilters(request.nextUrl.searchParams)] };
  const where = filters;
  const orderBy = ticketOrderBy(request.nextUrl.searchParams.get('sort'));
  const encoder = new TextEncoder();
  let skip = 0;
  const batchSize = 250;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode('Ticket ID,Issue,Property,Unit,Category,Priority,Submitted UTC,Resolution target UTC,SLA status,Assigned person,Status\r\n'));
    },
    async pull(controller) {
      try {
        const tickets = await prisma.maintenanceTicket.findMany({
          where, orderBy, skip, take: batchSize, include: ticketListInclude,
        });
        if (!tickets.length) { controller.close(); return; }
        const lines = tickets.map((ticket) => [
          ticket.reference ?? ticket.id,
          ticket.title,
          ticket.space?.property.name ?? ticket.listing?.title ?? ticket.unit?.building?.name ?? ticket.unit?.organization.name ?? '',
          ticket.space?.identifier ?? ticket.unit?.unitNumber ?? ticket.space?.name ?? '',
          ticket.subcategory ?? ticket.category,
          ticket.priority,
          ticket.createdAt.toISOString(),
          ticket.resolutionDueAt?.toISOString() ?? '',
          getTicketSlaState(ticket),
          ticket.assignedToUser?.fullName ?? '',
          ticket.status,
        ].map(cell).join(','));
        controller.enqueue(encoder.encode(lines.join('\r\n') + '\r\n'));
        skip += tickets.length;
        if (tickets.length < batchSize) controller.close();
      } catch (error) {
        console.error('[GET maintenance export] failed', error);
        controller.error(error);
      }
    },
  });
  return new NextResponse(stream, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="maintenance-requests.csv"',
      'Cache-Control': 'private, no-store',
    },
  });
}
