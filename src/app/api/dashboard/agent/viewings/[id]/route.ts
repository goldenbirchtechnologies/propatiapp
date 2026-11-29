import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { getActiveAgentAssignment, hasAgentPermission } from '@/lib/agent-access';
import { prisma } from '@/lib/prisma';

const patchSchema = z.object({
  action: z.enum(['status', 'reschedule', 'update', 'delete']),
  status: z.string().optional(),
  startAt: z.coerce.date().optional(),
  endAt: z.coerce.date().optional(),
  notes: z.string().trim().max(5000).optional(),
}).superRefine((value, ctx) => { if (value.action === 'reschedule' && (!value.startAt || !value.endAt || value.endAt <= value.startAt)) ctx.addIssue({ code: 'custom', path: ['endAt'], message: 'End time must be after start time' }); });

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authResult = await withAuth(request, ['agent']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  try {
    const input = patchSchema.parse(await request.json());
    const { id } = await params;
    const viewing = await prisma.agentViewing.findFirst({ where: { id, agentId: user.id }, select: { id: true, listingId: true, status: true, startAt: true, endAt: true } });
    if (!viewing) return NextResponse.json({ error: 'Appointment not found' }, { status: 404 });
    const assignment = await getActiveAgentAssignment(user.id, viewing.listingId);
    if (!assignment || !hasAgentPermission(assignment.permissions, 'schedule_viewings')) return NextResponse.json({ error: 'You no longer have permission for this property' }, { status: 403 });
    if (input.action === 'delete') {
      if (['completed', 'cancelled'].includes(viewing.status)) return NextResponse.json({ error: 'Completed or cancelled appointments are preserved for history' }, { status: 409 });
      await prisma.agentViewing.update({ where: { id: viewing.id }, data: { status: 'cancelled' } });
      return NextResponse.json({ success: true });
    }
    if (input.action === 'reschedule') {
      const conflict = await prisma.agentViewing.findFirst({ where: { agentId: user.id, id: { not: viewing.id }, status: { notIn: ['cancelled', 'declined'] }, startAt: { lt: input.endAt }, endAt: { gt: input.startAt } }, select: { id: true } });
      if (conflict) return NextResponse.json({ error: 'The new time overlaps another appointment' }, { status: 409 });
      const updated = await prisma.agentViewing.update({ where: { id: viewing.id }, data: { startAt: input.startAt, endAt: input.endAt, status: 'rescheduled' } });
      return NextResponse.json({ success: true, data: updated });
    }
    const updated = await prisma.agentViewing.update({ where: { id: viewing.id }, data: input.action === 'status' ? { status: input.status } : { notes: input.notes } });
    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Invalid appointment update', details: error.flatten() }, { status: 400 });
    console.error('Agent viewing update error:', error);
    return NextResponse.json({ error: 'Unable to update appointment' }, { status: 500 });
  }
}
