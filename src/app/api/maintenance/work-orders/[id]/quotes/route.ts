import { Prisma } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { requirePlan } from '@/lib/entitlements';
import { prisma } from '@/lib/prisma';
import { canManageMaintenanceTicket, canViewMaintenanceTicket } from '@/lib/facility/tickets';

const quoteSchema = z.object({
  contractorId: z.string().min(1).nullable().optional(),
  contractorName: z.string().trim().min(2).max(180).optional(),
  amount: z.number().finite().nonnegative().max(1_000_000_000),
  labourBreakdown: z.number().finite().nonnegative().max(1_000_000_000).nullable().optional(),
  materialsBreakdown: z.number().finite().nonnegative().max(1_000_000_000).nullable().optional(),
  additionalCosts: z.number().finite().nonnegative().max(1_000_000_000).nullable().optional(),
  validUntil: z.string().datetime().nullable().optional(),
}).refine((body) => !!body.contractorId || !!body.contractorName?.trim(), { path: ['contractorName'], message: 'Enter a contractor name or select a contractor' });

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  if (auth.user.role === 'estate_manager') {
    const denied = await requirePlan(auth.user.id, 'ESTATE_STARTER');
    if (denied) return denied;
  }
  const { id } = await params;
  try {
    const workOrder = await prisma.maintenanceWorkOrder.findUnique({ where: { id }, select: { id: true, ticket: true } });
    if (!workOrder) return NextResponse.json({ error: 'Work order not found' }, { status: 404 });
    if (!await canManageMaintenanceTicket(auth.user, workOrder.ticket, 'view')) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    const quotes = await prisma.maintenanceWorkOrderQuote.findMany({ where: { workOrderId: id }, include: { contractor: { select: { id: true, businessName: true } } }, orderBy: { amount: 'asc' } });
    return NextResponse.json({ success: true, data: quotes }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('[GET maintenance quotes] failed', error);
    return NextResponse.json({ error: 'Quotes are temporarily unavailable' }, { status: 503 });
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request, ['estate_manager', 'landlord', 'agent', 'admin']);
  if (auth instanceof NextResponse) return auth;
  if (auth.user.role === 'estate_manager') {
    const denied = await requirePlan(auth.user.id, 'ESTATE_STARTER');
    if (denied) return denied;
  }
  const { id } = await params;
  try {
    const body = quoteSchema.parse(await request.json());
    const workOrder = await prisma.maintenanceWorkOrder.findUnique({ where: { id }, include: { ticket: true } });
    if (!workOrder) return NextResponse.json({ error: 'Work order not found' }, { status: 404 });
    if (!await canManageMaintenanceTicket(auth.user, workOrder.ticket, 'update')) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    if (!['draft', 'awaiting_approval'].includes(workOrder.status)) return NextResponse.json({ error: 'Quotes can only be recorded before work is dispatched' }, { status: 409 });
    let contractor: { id: string; businessName: string } | null = null;
    if (body.contractorId) {
      contractor = await prisma.maintenanceContractor.findFirst({ where: { id: body.contractorId, orgId: workOrder.orgId, active: true }, select: { id: true, businessName: true } });
      if (!contractor) return NextResponse.json({ error: 'Contractor is not available to this organisation' }, { status: 403 });
    }
    const quote = await prisma.maintenanceWorkOrderQuote.create({
      data: {
        workOrderId: id, contractorId: contractor?.id ?? null,
        contractorName: contractor?.businessName ?? body.contractorName ?? '', amount: new Prisma.Decimal(body.amount),
        labourBreakdown: body.labourBreakdown == null ? null : new Prisma.Decimal(body.labourBreakdown),
        materialsBreakdown: body.materialsBreakdown == null ? null : new Prisma.Decimal(body.materialsBreakdown),
        additionalCosts: body.additionalCosts == null ? null : new Prisma.Decimal(body.additionalCosts),
        validUntil: body.validUntil ? new Date(body.validUntil) : null, submittedById: auth.user.id,
      }, include: { contractor: { select: { id: true, businessName: true } } },
    });
    await prisma.maintenanceWorkOrderActivity.create({ data: { workOrderId: id, actorId: auth.user.id, kind: 'quote_received', message: `Quote received from ${quote.contractorName}.` } });
    return NextResponse.json({ success: true, data: quote }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Validation error', details: error.flatten() }, { status: 400 });
    console.error('[POST maintenance quote] failed', error);
    return NextResponse.json({ error: 'Quote could not be recorded' }, { status: 503 });
  }
}
