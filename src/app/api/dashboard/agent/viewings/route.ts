import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { getActiveAgentAssignment, getAgentPermissionListingIds, hasAgentPermission } from '@/lib/agent-access';
import { prisma } from '@/lib/prisma';

const viewingSchema = z.object({
  listingId: z.string().min(1),
  unitId: z.string().optional().nullable(),
  leadId: z.string().optional().nullable(),
  startAt: z.coerce.date(),
  endAt: z.coerce.date(),
  notes: z.string().trim().max(5000).optional(),
}).superRefine((value, ctx) => {
  if (value.endAt <= value.startAt) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['endAt'], message: 'End time must be after start time' });
});

export async function GET(request: NextRequest) {
  const authResult = await withAuth(request, ['agent']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  const listingIds = await getAgentPermissionListingIds(user.id, 'schedule_viewings', 'view_viewings');
  const viewings = await prisma.agentViewing.findMany({
    where: { agentId: user.id, listingId: { in: listingIds }, status: { not: 'cancelled' } },
    include: { listing: { select: { id: true, title: true, address: true } }, lead: { select: { id: true, name: true, phone: true } }, unit: { select: { id: true, unitNumber: true } } },
    orderBy: { startAt: 'asc' },
    take: 100,
  });
  return NextResponse.json({ success: true, data: viewings });
}

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request, ['agent']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  try {
    const input = viewingSchema.parse(await request.json());
    const assignment = await getActiveAgentAssignment(user.id, input.listingId);
    if (!assignment || !hasAgentPermission(assignment.permissions, 'schedule_viewings')) {
      return NextResponse.json({ error: 'Your assignment does not include viewing scheduling for this property' }, { status: 403 });
    }
    const conflict = await prisma.agentViewing.findFirst({
      where: { agentId: user.id, status: { not: 'cancelled' }, startAt: { lt: input.endAt }, endAt: { gt: input.startAt } },
      select: { id: true },
    });
    if (conflict) return NextResponse.json({ error: 'This viewing overlaps another scheduled event' }, { status: 409 });
    if (input.leadId) {
      const lead = await prisma.agentLead.findFirst({ where: { id: input.leadId, agentId: user.id, listingId: input.listingId }, select: { id: true } });
      if (!lead) return NextResponse.json({ error: 'Lead not found for this property' }, { status: 404 });
    }
    const viewing = await prisma.agentViewing.create({
      data: { agentId: user.id, listingId: input.listingId, unitId: input.unitId || null, leadId: input.leadId || null, startAt: input.startAt, endAt: input.endAt, notes: input.notes || null },
      include: { listing: { select: { id: true, title: true, address: true } }, lead: { select: { id: true, name: true } } },
    });
    return NextResponse.json({ success: true, data: viewing }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Invalid viewing details', details: error.flatten() }, { status: 400 });
    console.error('Agent viewing create error:', error);
    return NextResponse.json({ error: 'Unable to schedule viewing' }, { status: 500 });
  }
}
