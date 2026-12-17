import { alertData } from '@/i18n/alert-data';
import { randomBytes } from 'crypto';
import { MaintenanceStatus, MaintenanceWorkOrderStatus, Prisma } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { requirePlan } from '@/lib/entitlements';
import { prisma } from '@/lib/prisma';
import { orgMaintenanceListingScope } from '@/lib/facility/org-access';
import { getMaintenanceStaffRecipientIds } from '@/lib/facility/notifications';

function nextDate(from: Date, months: number) {
  const date = new Date(from);
  date.setMonth(date.getMonth() + months);
  return date;
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request, ['estate_manager']);
  if (auth instanceof NextResponse) return auth;
  const denied = await requirePlan(auth.user.id, 'ESTATE_STARTER');
  if (denied) return denied;
  const { id } = await params;
  try {
    const schedule = await prisma.maintenanceSchedule.findUnique({ where: { id } });
    if (!schedule || !schedule.active) return NextResponse.json({ error: 'Active schedule not found' }, { status: 404 });
    const scope = await orgMaintenanceListingScope(auth.user.id, schedule.orgId, 'create');
    if (!scope || (!scope.all && !scope.listingIds.includes(schedule.listingId))) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    if (schedule.nextDueAt > new Date()) return NextResponse.json({ error: 'This maintenance task is not due yet' }, { status: 409 });
    const existing = await prisma.maintenanceWorkOrder.findFirst({ where: { scheduleId: id, status: { notIn: ['completed', 'cancelled'] } }, select: { id: true, reference: true } });
    if (existing) return NextResponse.json({ error: 'An active work order already exists for this schedule', data: existing }, { status: 409 });
    if (schedule.contractorId) {
      const contractor = await prisma.maintenanceContractor.findFirst({ where: { id: schedule.contractorId, orgId: schedule.orgId, active: true, verifiedAt: { not: null } }, select: { id: true } });
      if (!contractor) return NextResponse.json({ error: 'Verify the scheduled contractor before generating a work order' }, { status: 409 });
    }
    const org = await prisma.organisation.findUnique({ where: { id: schedule.orgId }, select: { maintenanceApprovalThreshold: true } });
    if (!org) return NextResponse.json({ error: 'Organisation not found' }, { status: 404 });
    const cost = schedule.estimatedBudget;
    const needsApproval = !!cost && cost.greaterThan(org.maintenanceApprovalThreshold);
    const months = schedule.frequency === 'monthly' ? 1 : schedule.frequency === 'quarterly' ? 3 : schedule.frequency === 'half_yearly' ? 6 : schedule.frequency === 'yearly' ? 12 : schedule.intervalMonths;
    const result = await prisma.$transaction(async (tx) => {
      const claim = await tx.maintenanceSchedule.updateMany({ where: { id, lastGeneratedAt: schedule.lastGeneratedAt }, data: { lastGeneratedAt: new Date() } });
      if (claim.count !== 1) throw new Error('SCHEDULE_ALREADY_GENERATED');
      const ticketReference = `PM-${new Date().getUTCFullYear()}-${randomBytes(4).toString('hex').toUpperCase()}`;
      const ticket = await tx.maintenanceTicket.create({ data: {
        orgId: schedule.orgId, listingId: schedule.listingId, raisedBy: auth.user.id, reference: ticketReference,
        title: `${schedule.assetName}: ${schedule.task.slice(0, 140)}`, description: `${schedule.location}. Scheduled preventive maintenance. ${schedule.task}`,
        category: schedule.category, subcategory: schedule.assetName.slice(0, 100), priority: 'medium', status: 'open' satisfies MaintenanceStatus,
      } });
      const workOrderReference = `WO-${new Date().getUTCFullYear()}-${randomBytes(5).toString('hex').toUpperCase()}`;
      const status: MaintenanceWorkOrderStatus = needsApproval ? 'awaiting_approval' : schedule.contractorId ? 'assigned' : 'draft';
      const workOrder = await tx.maintenanceWorkOrder.create({ data: {
        reference: workOrderReference, orgId: schedule.orgId, ticketId: ticket.id, scheduleId: schedule.id,
        contractorId: schedule.contractorId, createdById: auth.user.id, title: schedule.assetName,
        scopeOfWork: schedule.task, status, approvalStatus: needsApproval ? 'pending' : 'not_required',
        approvalRequestedAt: needsApproval ? new Date() : null, estimatedCost: cost ? new Prisma.Decimal(cost) : null,
        approvedBudget: needsApproval ? null : cost ? new Prisma.Decimal(cost) : null,
      } });
      await tx.maintenanceWorkOrderActivity.create({ data: { workOrderId: workOrder.id, actorId: auth.user.id, kind: 'preventive_schedule_generated', message: `Generated from recurring schedule for ${schedule.assetName}.` } });
      await tx.maintenanceActivity.create({ data: { ticketId: ticket.id, actorId: auth.user.id, kind: 'submitted', message: 'Preventive maintenance work was generated from a recurring schedule.' } });
      const recipients = await getMaintenanceStaffRecipientIds({ id: ticket.id, orgId: ticket.orgId, listingId: ticket.listingId, spaceId: ticket.spaceId, unitId: ticket.unitId, tenantId: ticket.tenantId, raisedBy: ticket.raisedBy, assignedTo: ticket.assignedTo });
      if (recipients.length) await tx.notification.createMany({ data: recipients.map((userId) => ({ userId, type: 'maintenance', title: 'Preventive maintenance due', body: `${workOrderReference}: ${schedule.assetName} · ${schedule.location}`, data: { alert: alertData('preventive', { reference: workOrderReference, asset: schedule.assetName, location: schedule.location ?? '' }), ticketId: ticket.id, workOrderId: workOrder.id, scheduleId: schedule.id } })) });
      return { ticket, workOrder, nextDueAt: nextDate(schedule.nextDueAt, months) };
    });
    return NextResponse.json({ success: true, data: result }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === 'SCHEDULE_ALREADY_GENERATED') return NextResponse.json({ error: 'This due occurrence has already generated a work order' }, { status: 409 });
    console.error('[POST generate maintenance schedule] failed', error);
    return NextResponse.json({ error: 'Due maintenance could not be generated' }, { status: 503 });
  }
}
