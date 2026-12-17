import { Prisma } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { requirePlan } from '@/lib/entitlements';
import { prisma } from '@/lib/prisma';
import { canManageMaintenanceTicket } from '@/lib/facility/tickets';

const decisionSchema = z.object({ decision: z.enum(['accepted', 'rejected']), note: z.string().trim().max(1200).optional() });

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string; quoteId: string }> }) {
  const auth = await withAuth(request, ['estate_manager', 'landlord', 'agent', 'admin']);
  if (auth instanceof NextResponse) return auth;
  if (auth.user.role === 'estate_manager') {
    const denied = await requirePlan(auth.user.id, 'ESTATE_STARTER');
    if (denied) return denied;
  }
  const { id, quoteId } = await params;
  try {
    const body = decisionSchema.parse(await request.json());
    const quote = await prisma.maintenanceWorkOrderQuote.findFirst({ where: { id: quoteId, workOrderId: id }, include: { workOrder: { include: { ticket: true } } } });
    if (!quote) return NextResponse.json({ error: 'Quote not found' }, { status: 404 });
    const order = quote.workOrder;
    if (!await canManageMaintenanceTicket(auth.user, order.ticket, 'update')) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    if (!['draft', 'awaiting_approval'].includes(order.status) || quote.status !== 'pending') return NextResponse.json({ error: 'This quote can no longer be decided' }, { status: 409 });
    if (body.decision === 'accepted' && quote.contractorId) {
      const verified = await prisma.maintenanceContractor.findFirst({ where: { id: quote.contractorId, orgId: order.orgId, active: true, verifiedAt: { not: null } }, select: { id: true } });
      if (!verified) return NextResponse.json({ error: 'Verify the contractor before selecting this quote' }, { status: 409 });
    }
    const org = await prisma.organisation.findUnique({ where: { id: order.orgId }, select: { maintenanceApprovalThreshold: true } });
    if (!org) return NextResponse.json({ error: 'Maintenance organisation not found' }, { status: 404 });
    const overLimit = quote.amount.greaterThan(org.maintenanceApprovalThreshold) && !order.emergencyAuthorisedAt;
    const result = await prisma.$transaction(async (tx) => {
      if (body.decision === 'accepted') {
        await tx.maintenanceWorkOrderQuote.updateMany({ where: { workOrderId: id, status: 'pending', id: { not: quoteId } }, data: { status: 'rejected', decidedById: auth.user.id, decidedAt: new Date(), decisionNote: 'Another quotation was selected.' } });
      }
      const selected = await tx.maintenanceWorkOrderQuote.update({ where: { id: quoteId }, data: { status: body.decision, decisionNote: body.note?.trim() ?? null, decidedById: auth.user.id, decidedAt: new Date() } });
      if (body.decision === 'accepted') {
        await tx.maintenanceWorkOrder.update({ where: { id }, data: {
          contractorId: quote.contractorId,
          estimatedCost: new Prisma.Decimal(quote.amount),
          approvalStatus: overLimit ? 'pending' : 'not_required',
          approvalRequestedAt: overLimit ? new Date() : null,
          approvedBudget: overLimit ? null : new Prisma.Decimal(quote.amount),
          approvedAt: null, approvedById: null,
          status: overLimit ? 'awaiting_approval' : quote.contractorId ? 'assigned' : 'draft',
        } });
      }
      await tx.maintenanceWorkOrderActivity.create({ data: { workOrderId: id, actorId: auth.user.id, kind: body.decision === 'accepted' ? 'quote_accepted' : 'quote_rejected', message: body.note?.trim() || `${body.decision === 'accepted' ? 'Selected' : 'Declined'} quote from ${quote.contractorName}.` } });
      return selected;
    });
    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Validation error', details: error.flatten() }, { status: 400 });
    console.error('[PATCH maintenance quote] failed', error);
    return NextResponse.json({ error: 'Quote decision could not be saved' }, { status: 503 });
  }
}
