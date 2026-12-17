import { alertData } from '@/i18n/alert-data';
import { MaintenanceWorkOrderStatus, Prisma } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { requirePlan } from '@/lib/entitlements';
import { prisma } from '@/lib/prisma';
import { canManageMaintenanceTicket, canViewMaintenanceTicket } from '@/lib/facility/tickets';
import { getMaintenanceStaffRecipientIds } from '@/lib/facility/notifications';

const statuses: Record<MaintenanceWorkOrderStatus, MaintenanceWorkOrderStatus[]> = {
  draft: ['awaiting_approval', 'approved', 'assigned', 'scheduled', 'cancelled'],
  awaiting_approval: ['cancelled'],
  approved: ['assigned', 'scheduled', 'cancelled'],
  assigned: ['scheduled', 'in_progress', 'on_hold', 'cancelled'],
  scheduled: ['in_progress', 'on_hold', 'cancelled'],
  in_progress: ['on_hold', 'completed', 'cancelled'],
  on_hold: ['in_progress', 'cancelled'],
  completed: [],
  cancelled: [],
};

const updateSchema = z.object({
  title: z.string().trim().min(3).max(200).optional(),
  scopeOfWork: z.string().trim().min(10).max(5000).optional(),
  materials: z.string().trim().max(3000).nullable().optional(),
  labourRequirements: z.string().trim().max(3000).nullable().optional(),
  contractorId: z.string().min(1).nullable().optional(),
  assignedStaffId: z.string().min(1).nullable().optional(),
  estimatedCost: z.number().finite().nonnegative().max(1_000_000_000).nullable().optional(),
  actualLabourCost: z.number().finite().nonnegative().max(1_000_000_000).nullable().optional(),
  materialCost: z.number().finite().nonnegative().max(1_000_000_000).nullable().optional(),
  additionalCosts: z.number().finite().nonnegative().max(1_000_000_000).nullable().optional(),
  finalCost: z.number().finite().nonnegative().max(1_000_000_000).nullable().optional(),
  invoiceReference: z.string().trim().max(200).nullable().optional(),
  scheduledAt: z.string().datetime().nullable().optional(),
  expectedDurationMinutes: z.number().int().positive().max(10080).nullable().optional(),
  accessInstructions: z.string().trim().max(3000).nullable().optional(),
  completionReport: z.string().trim().min(10).max(5000).nullable().optional(),
  status: z.nativeEnum(MaintenanceWorkOrderStatus).optional(),
}).refine((value) => Object.values(value).some((item) => item !== undefined), { message: 'No changes provided' });

type Params = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: Params) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  if (auth.user.role === 'estate_manager') {
    const denied = await requirePlan(auth.user.id, 'ESTATE_STARTER');
    if (denied) return denied;
  }
  const { id } = await params;
  try {
    const workOrder = await prisma.maintenanceWorkOrder.findUnique({
      where: { id }, include: {
        ticket: { select: { id: true, orgId: true, listingId: true, spaceId: true, unitId: true, tenantId: true, raisedBy: true, assignedTo: true } },
        contractor: { select: { id: true, businessName: true, phone: true, email: true, verifiedAt: true } },
        quotes: { orderBy: { amount: 'asc' }, include: { contractor: { select: { businessName: true } } } },
        activities: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!workOrder) return NextResponse.json({ error: 'Work order not found' }, { status: 404 });
    const { ticket, ...record } = workOrder;
    const canView = await canViewMaintenanceTicket(auth.user, ticket);
    if (!canView) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    if (auth.user.role === 'tenant') {
      return NextResponse.json({ success: true, data: {
        id: record.id, reference: record.reference, ticketId: record.ticketId, title: record.title,
        scopeOfWork: record.scopeOfWork, status: record.status, scheduledAt: record.scheduledAt,
        expectedDurationMinutes: record.expectedDurationMinutes, completionReport: record.completionReport,
        completedAt: record.completedAt, createdAt: record.createdAt, updatedAt: record.updatedAt,
        contractor: record.contractor ? { businessName: record.contractor.businessName } : null,
      } }, { headers: { 'Cache-Control': 'private, no-store' } });
    }
    return NextResponse.json({ success: true, data: record }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('[GET maintenance work order] failed', error);
    return NextResponse.json({ error: 'Work order is temporarily unavailable' }, { status: 503 });
  }
}

export async function PATCH(request: NextRequest, { params }: Params) {
  const auth = await withAuth(request, ['estate_manager', 'landlord', 'agent', 'admin']);
  if (auth instanceof NextResponse) return auth;
  if (auth.user.role === 'estate_manager') {
    const denied = await requirePlan(auth.user.id, 'ESTATE_STARTER');
    if (denied) return denied;
  }
  const { id } = await params;
  try {
    const body = updateSchema.parse(await request.json());
    const existing = await prisma.maintenanceWorkOrder.findUnique({ where: { id }, include: { ticket: true } });
    if (!existing) return NextResponse.json({ error: 'Work order not found' }, { status: 404 });
    if (!await canManageMaintenanceTicket(auth.user, existing.ticket, 'update')) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    if (existing.status === 'completed' || existing.status === 'cancelled') return NextResponse.json({ error: 'This work order is closed to updates' }, { status: 409 });

    if (body.contractorId) {
      const contractor = await prisma.maintenanceContractor.findFirst({ where: {
        id: body.contractorId, orgId: existing.orgId, active: true, verifiedAt: { not: null },
        OR: [{ serviceCategories: { isEmpty: true } }, { serviceCategories: { has: existing.ticket.subcategory ?? existing.ticket.category } }, { serviceCategories: { has: existing.ticket.category } }],
      }, select: { id: true } });
      if (!contractor) return NextResponse.json({ error: 'Select an active, verified contractor approved for this service category' }, { status: 403 });
    }
    if (body.assignedStaffId) {
      const staffIds = await getMaintenanceStaffRecipientIds(existing.ticket);
      if (!staffIds.includes(body.assignedStaffId)) return NextResponse.json({ error: 'Select a team member authorised for this property' }, { status: 403 });
    }

    const nextEstimatedCost = body.estimatedCost === undefined ? existing.estimatedCost : body.estimatedCost === null ? null : new Prisma.Decimal(body.estimatedCost);
    const org = await prisma.organisation.findUnique({ where: { id: existing.orgId }, select: { maintenanceApprovalThreshold: true } });
    if (!org) return NextResponse.json({ error: 'Maintenance organisation not found' }, { status: 404 });
    const exceedsApprovalLimit = !!nextEstimatedCost && nextEstimatedCost.greaterThan(org.maintenanceApprovalThreshold);
    const exceedsApprovedBudget = !!nextEstimatedCost && !!existing.approvedBudget && nextEstimatedCost.greaterThan(existing.approvedBudget);
    const needsApproval = exceedsApprovalLimit && (!existing.approvedBudget || exceedsApprovedBudget) && !existing.emergencyAuthorisedAt;
    let nextApproval = existing.approvalStatus;
    let nextStatus = body.status ?? existing.status;
    let approvalRequestedAt = existing.approvalRequestedAt;
    let approvedBudget: Prisma.Decimal | null = existing.approvedBudget;
    if (needsApproval) {
      nextApproval = 'pending';
      nextStatus = 'awaiting_approval';
      approvalRequestedAt = new Date();
      approvedBudget = null;
    } else if (body.estimatedCost !== undefined && (existing.approvalStatus === 'pending' || existing.approvalStatus === 'rejected')) {
      nextApproval = 'not_required';
      nextStatus = existing.contractorId || existing.assignedStaffId ? 'assigned' : 'draft';
      approvedBudget = nextEstimatedCost;
    }

    if (body.status) {
      if (body.status === 'approved' && nextApproval === 'pending') return NextResponse.json({ error: 'This work order needs the landlord approval action' }, { status: 409 });
      if (!statuses[existing.status].includes(body.status)) return NextResponse.json({ error: 'Invalid work order status transition' }, { status: 409 });
      nextStatus = body.status;
    }
    const contractorId = body.contractorId === undefined ? existing.contractorId : body.contractorId;
    const assignedStaffId = body.assignedStaffId === undefined ? existing.assignedStaffId : body.assignedStaffId;
    const scheduledAt = body.scheduledAt === undefined ? existing.scheduledAt : body.scheduledAt ? new Date(body.scheduledAt) : null;
    const completionReport = body.completionReport === undefined ? existing.completionReport : body.completionReport;
    if (nextStatus === 'assigned' && !contractorId && !assignedStaffId) return NextResponse.json({ error: 'Assign a contractor or team member before dispatch' }, { status: 409 });
    if (nextStatus === 'scheduled' && !scheduledAt) return NextResponse.json({ error: 'Set a visit time before scheduling this work order' }, { status: 409 });
    if (nextStatus === 'scheduled' && !contractorId && !assignedStaffId) return NextResponse.json({ error: 'Assign a contractor or team member before scheduling this work order' }, { status: 409 });
    if (nextStatus === 'completed' && !completionReport?.trim()) return NextResponse.json({ error: 'Add a completion report before completing the work order' }, { status: 400 });
    if (nextApproval === 'pending' && ['approved', 'assigned', 'scheduled', 'in_progress', 'completed'].includes(nextStatus)) {
      return NextResponse.json({ error: 'Work cannot proceed while approval is pending' }, { status: 409 });
    }

    const now = new Date();
    const saved = await prisma.$transaction(async (tx) => {
      const updated = await tx.maintenanceWorkOrder.update({
        where: { id }, data: {
          ...(body.title !== undefined ? { title: body.title } : {}),
          ...(body.scopeOfWork !== undefined ? { scopeOfWork: body.scopeOfWork } : {}),
          ...(body.materials !== undefined ? { materials: body.materials } : {}),
          ...(body.labourRequirements !== undefined ? { labourRequirements: body.labourRequirements } : {}),
          contractorId, assignedStaffId, scheduledAt,
          ...(body.expectedDurationMinutes !== undefined ? { expectedDurationMinutes: body.expectedDurationMinutes } : {}),
          ...(body.accessInstructions !== undefined ? { accessInstructions: body.accessInstructions } : {}),
          ...(body.estimatedCost !== undefined ? { estimatedCost: nextEstimatedCost } : {}),
          ...(body.actualLabourCost !== undefined ? { actualLabourCost: body.actualLabourCost === null ? null : new Prisma.Decimal(body.actualLabourCost) } : {}),
          ...(body.materialCost !== undefined ? { materialCost: body.materialCost === null ? null : new Prisma.Decimal(body.materialCost) } : {}),
          ...(body.additionalCosts !== undefined ? { additionalCosts: body.additionalCosts === null ? null : new Prisma.Decimal(body.additionalCosts) } : {}),
          ...(body.finalCost !== undefined ? { finalCost: body.finalCost === null ? null : new Prisma.Decimal(body.finalCost) } : {}),
          ...(body.invoiceReference !== undefined ? { invoiceReference: body.invoiceReference } : {}),
          ...(body.completionReport !== undefined ? { completionReport } : {}),
          status: nextStatus, approvalStatus: nextApproval, approvalRequestedAt, approvedBudget,
          completedAt: nextStatus === 'completed' ? now : existing.completedAt,
        },
      });
      const statusChanged = updated.status !== existing.status;
      await tx.maintenanceWorkOrderActivity.create({ data: {
        workOrderId: id, actorId: auth.user.id,
        kind: statusChanged ? 'status_changed' : 'updated',
        message: statusChanged ? `${existing.status} → ${updated.status}` : 'Work order details updated.',
        fromStatus: statusChanged ? existing.status : null, toStatus: statusChanged ? updated.status : null,
      } });
      if ((updated.status === 'scheduled' || updated.status === 'completed') && existing.ticket.tenantId) {
        await tx.notification.create({ data: {
          userId: existing.ticket.tenantId, type: 'maintenance',
          title: updated.status === 'scheduled' ? 'Maintenance visit scheduled' : 'Repair work completed',
          body: `${existing.reference}: ${updated.status === 'scheduled' ? `visit scheduled for ${scheduledAt?.toLocaleString('en-NG')}` : 'the contractor marked the work complete; please verify the request'}.`,
          data: { alert: alertData(updated.status === 'scheduled' ? 'scheduled' : 'done', { reference: existing.reference, visit: scheduledAt?.toISOString() ?? '' }), ticketId: existing.ticketId, workOrderId: id, status: updated.status },
        } });
      }
      if (updated.status === 'completed' && existing.scheduleId) {
        const schedule = await tx.maintenanceSchedule.findUnique({ where: { id: existing.scheduleId }, select: { id: true, nextDueAt: true, frequency: true, intervalMonths: true } });
        if (schedule) {
          const months = schedule.frequency === 'monthly' ? 1 : schedule.frequency === 'quarterly' ? 3 : schedule.frequency === 'half_yearly' ? 6 : schedule.frequency === 'yearly' ? 12 : schedule.intervalMonths;
          const nextDueAt = new Date(schedule.nextDueAt);
          nextDueAt.setMonth(nextDueAt.getMonth() + months);
          await tx.maintenanceSchedule.update({ where: { id: schedule.id }, data: { lastServicedAt: now, nextDueAt, lastGeneratedAt: null } });
        }
      }
      return tx.maintenanceWorkOrder.findUniqueOrThrow({
        where: { id }, include: { contractor: { select: { id: true, businessName: true, phone: true, email: true, verifiedAt: true } }, quotes: true, activities: { orderBy: { createdAt: 'asc' } } },
      });
    });
    return NextResponse.json({ success: true, data: saved });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Validation error', details: error.flatten() }, { status: 400 });
    console.error('[PATCH maintenance work order] failed', error);
    return NextResponse.json({ error: 'Work order could not be updated. Refresh and try again.' }, { status: 503 });
  }
}
