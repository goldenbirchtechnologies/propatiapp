import { alertData } from '@/i18n/alert-data';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { canManageMaintenanceTicket } from '@/lib/facility/tickets';

const bodySchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  reason: z.string().trim().max(1500).optional(),
  approvedBudget: z.number().finite().nonnegative().max(1_000_000_000).optional(),
}).refine((value) => value.decision !== 'rejected' || !!value.reason?.trim(), {
  path: ['reason'], message: 'Give a reason when rejecting this work order',
});

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request, ['landlord', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    const body = bodySchema.parse(await request.json());
    const workOrder = await prisma.maintenanceWorkOrder.findUnique({ where: { id }, include: { ticket: true } });
    if (!workOrder) return NextResponse.json({ error: 'Work order not found' }, { status: 404 });
    if (!await canManageMaintenanceTicket(auth.user, workOrder.ticket, 'update')) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    if (workOrder.approvalStatus !== 'pending' || workOrder.status !== 'awaiting_approval') {
      return NextResponse.json({ error: 'This work order is not waiting for approval' }, { status: 409 });
    }
    const now = new Date();
    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.maintenanceWorkOrder.update({
        where: { id }, data: body.decision === 'approved' ? {
          approvalStatus: 'approved', status: 'approved', approvedAt: now, approvedById: auth.user.id,
          approvedBudget: body.approvedBudget ?? workOrder.estimatedCost,
          approvalReason: body.reason?.trim() || null,
        } : {
          approvalStatus: 'rejected', status: 'draft', approvedAt: null, approvedById: auth.user.id,
          approvalReason: body.reason!.trim(),
        },
      });
      await tx.maintenanceWorkOrderActivity.create({ data: {
        workOrderId: id, actorId: auth.user.id,
        kind: body.decision === 'approved' ? 'approval_granted' : 'approval_rejected',
        message: body.decision === 'approved' ? (body.reason?.trim() || 'Landlord approval recorded.') : body.reason!.trim(),
        fromStatus: workOrder.status, toStatus: saved.status,
      } });
      const recipients = new Set([workOrder.createdById, workOrder.ticket.tenantId].filter((userId): userId is string => !!userId));
      if (recipients.size) await tx.notification.createMany({ data: [...recipients].map((userId) => ({
        userId, type: 'maintenance',
        title: body.decision === 'approved' ? 'Maintenance work approved' : 'Maintenance work approval declined',
        body: `${workOrder.reference}: ${body.decision === 'approved' ? 'the estimate has been approved' : 'the estimate was declined'}.`,
        data: { alert: alertData(body.decision === 'approved' ? 'approved' : 'declined', { reference: workOrder.reference }), ticketId: workOrder.ticketId, workOrderId: id, decision: body.decision },
      })) });
      return tx.maintenanceWorkOrder.findUniqueOrThrow({
        where: { id }, include: { contractor: { select: { id: true, businessName: true, verifiedAt: true } }, quotes: true, activities: { orderBy: { createdAt: 'asc' } } },
      });
    });
    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Validation error', details: error.flatten() }, { status: 400 });
    console.error('[POST work order approval] failed', error);
    return NextResponse.json({ error: 'Approval could not be recorded. Please try again.' }, { status: 503 });
  }
}
