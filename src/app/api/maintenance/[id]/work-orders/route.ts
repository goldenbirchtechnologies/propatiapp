import { randomBytes } from 'crypto';
import { MaintenanceWorkOrderStatus, Prisma, MaintenanceApprovalStatus } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { requirePlan } from '@/lib/entitlements';
import { prisma } from '@/lib/prisma';
import { canManageMaintenanceTicket, canViewMaintenanceTicket } from '@/lib/facility/tickets';
import { getMaintenanceStaffRecipientIds } from '@/lib/facility/notifications';

const createSchema = z.object({
  title: z.string().trim().min(3).max(200),
  scopeOfWork: z.string().trim().min(10).max(5000),
  materials: z.string().trim().max(3000).optional().nullable(),
  labourRequirements: z.string().trim().max(3000).optional().nullable(),
  contractorId: z.string().min(1).optional().nullable(),
  assignedStaffId: z.string().min(1).optional().nullable(),
  estimatedCost: z.number().finite().nonnegative().max(1_000_000_000).optional().nullable(),
  scheduledAt: z.string().datetime().optional().nullable(),
  expectedDurationMinutes: z.number().int().positive().max(10080).optional().nullable(),
  accessInstructions: z.string().trim().max(3000).optional().nullable(),
  emergencyAuthorised: z.boolean().default(false),
  emergencyAuthorisationReason: z.string().trim().min(5).max(1000).optional(),
});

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
    const ticket = await prisma.maintenanceTicket.findUnique({ where: { id } });
    if (!ticket) return NextResponse.json({ error: 'Maintenance request not found' }, { status: 404 });
    if (!await canViewMaintenanceTicket(auth.user, ticket)) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    const workOrders = await prisma.maintenanceWorkOrder.findMany({
      where: { ticketId: id },
      orderBy: { createdAt: 'desc' },
      include: {
        contractor: { select: { id: true, businessName: true, phone: true, email: true, verifiedAt: true } },
        quotes: { orderBy: { amount: 'asc' }, include: { contractor: { select: { businessName: true } } } },
        activities: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (auth.user.role === 'tenant') {
      const visible = workOrders.map(({ id: workOrderId, reference, title, scopeOfWork, status, scheduledAt, expectedDurationMinutes, completionReport, completedAt, createdAt, updatedAt, contractor }) => ({
        id: workOrderId, reference, title, scopeOfWork, status, scheduledAt, expectedDurationMinutes,
        completionReport, completedAt, createdAt, updatedAt,
        contractor: contractor ? { businessName: contractor.businessName } : null,
      }));
      return NextResponse.json({ success: true, data: visible }, { headers: { 'Cache-Control': 'private, no-store' } });
    }
    return NextResponse.json({ success: true, data: workOrders }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('[GET maintenance work orders] failed', error);
    return NextResponse.json({ error: 'Work orders are temporarily unavailable' }, { status: 503 });
  }
}

export async function POST(request: NextRequest, { params }: Params) {
  const auth = await withAuth(request, ['estate_manager', 'landlord', 'agent', 'admin']);
  if (auth instanceof NextResponse) return auth;
  if (auth.user.role === 'estate_manager') {
    const denied = await requirePlan(auth.user.id, 'ESTATE_STARTER');
    if (denied) return denied;
  }
  const { id } = await params;
  try {
    const body = createSchema.parse(await request.json());
    const ticket = await prisma.maintenanceTicket.findUnique({ where: { id } });
    if (!ticket) return NextResponse.json({ error: 'Maintenance request not found' }, { status: 404 });
    if (!await canManageMaintenanceTicket(auth.user, ticket, 'create')) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    if (!ticket.orgId) return NextResponse.json({ error: 'This property has no maintenance organisation configured' }, { status: 409 });
    if (body.scheduledAt && !body.contractorId && !body.assignedStaffId) return NextResponse.json({ error: 'Assign a verified contractor or team member before scheduling this work order' }, { status: 409 });
    if (body.emergencyAuthorised && (ticket.priority !== 'urgent' || !body.emergencyAuthorisationReason)) {
      return NextResponse.json({ error: 'Emergency authorisation requires an urgent request and a recorded reason' }, { status: 400 });
    }

    if (body.contractorId) {
      const contractor = await prisma.maintenanceContractor.findFirst({
        where: {
          id: body.contractorId, orgId: ticket.orgId, active: true, verifiedAt: { not: null },
          OR: [{ serviceCategories: { isEmpty: true } }, { serviceCategories: { has: ticket.subcategory ?? ticket.category } }, { serviceCategories: { has: ticket.category } }],
        }, select: { id: true },
      });
      if (!contractor) return NextResponse.json({ error: 'Select an active, verified contractor approved for this service category' }, { status: 403 });
    }
    if (body.assignedStaffId) {
      const staffIds = await getMaintenanceStaffRecipientIds(ticket);
      if (!staffIds.includes(body.assignedStaffId)) return NextResponse.json({ error: 'Select a team member authorised for this property' }, { status: 403 });
    }

    const org = await prisma.organisation.findUnique({ where: { id: ticket.orgId }, select: { maintenanceApprovalThreshold: true } });
    if (!org) return NextResponse.json({ error: 'Maintenance organisation not found' }, { status: 404 });
    const estimated = body.estimatedCost == null ? null : new Prisma.Decimal(body.estimatedCost);
    const requiresApproval = !!estimated && estimated.greaterThan(org.maintenanceApprovalThreshold) && !body.emergencyAuthorised;
    const approvalStatus: MaintenanceApprovalStatus = requiresApproval ? 'pending' : 'not_required';
    const initialStatus: MaintenanceWorkOrderStatus = requiresApproval
      ? 'awaiting_approval'
      : body.scheduledAt ? 'scheduled'
        : body.contractorId || body.assignedStaffId ? 'assigned'
          : 'draft';
    const reference = `WO-${new Date().getUTCFullYear()}-${randomBytes(5).toString('hex').toUpperCase()}`;
    const emergencyNote = body.emergencyAuthorised ? `Emergency authorisation: ${body.emergencyAuthorisationReason}` : null;

    const workOrder = await prisma.$transaction(async (tx) => {
      const saved = await tx.maintenanceWorkOrder.create({
        data: {
          reference, orgId: ticket.orgId!, ticketId: ticket.id, contractorId: body.contractorId ?? null,
          assignedStaffId: body.assignedStaffId ?? null, createdById: auth.user.id,
          title: body.title, scopeOfWork: body.scopeOfWork, materials: body.materials ?? null,
          labourRequirements: body.labourRequirements ?? null, status: body.emergencyAuthorised ? 'approved' : initialStatus,
          approvalStatus, approvalRequestedAt: requiresApproval ? new Date() : null,
          approvedBudget: requiresApproval ? null : estimated,
          approvedAt: body.emergencyAuthorised ? new Date() : null,
          approvedById: body.emergencyAuthorised ? auth.user.id : null,
          emergencyAuthorisedAt: body.emergencyAuthorised ? new Date() : null,
          emergencyAuthorisedById: body.emergencyAuthorised ? auth.user.id : null,
          estimatedCost: estimated,
          scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : null,
          expectedDurationMinutes: body.expectedDurationMinutes ?? null,
          accessInstructions: body.accessInstructions ?? null,
        },
      });
      await tx.maintenanceWorkOrderActivity.create({ data: {
        workOrderId: saved.id, actorId: auth.user.id, kind: body.emergencyAuthorised ? 'emergency_authorised' : 'created',
        message: emergencyNote ?? (requiresApproval ? 'Approval requested because the estimate exceeds the organisation limit.' : 'Work order created.'),
        toStatus: saved.status,
      } });
      if (ticket.tenantId) await tx.notification.create({ data: {
        userId: ticket.tenantId, type: 'maintenance', title: 'Repair work has been planned',
        body: `${reference} was created for ${ticket.reference ?? ticket.id}.`, data: { ticketId: ticket.id, workOrderId: saved.id, messageKey: 'repairPlanned', work: reference, ticket: ticket.reference ?? ticket.id },
      } });
      return tx.maintenanceWorkOrder.findUniqueOrThrow({
        where: { id: saved.id }, include: { contractor: { select: { id: true, businessName: true, phone: true, email: true } }, quotes: true, activities: true },
      });
    });

    return NextResponse.json({ success: true, data: workOrder }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Validation error', details: error.flatten() }, { status: 400 });
    console.error('[POST maintenance work order] failed', error);
    return NextResponse.json({ error: 'Work order could not be created. Please try again.' }, { status: 503 });
  }
}
