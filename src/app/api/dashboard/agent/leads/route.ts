import {requirePlan} from '@/lib/entitlements'
import { quotaError } from '@/lib/plans';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { getActiveAgentAssignment, getAgentPermissionListingIds, hasAgentPermission } from '@/lib/agent-access';
import { prisma } from '@/lib/prisma';

const leadSchema = z.object({
  listingId: z.string().min(1),
  unitId: z.string().optional().nullable(),
  name: z.string().trim().min(2).max(120),
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().trim().max(40).optional(),
  source: z.string().trim().min(1).max(40).default('manual'),
  intent: z.enum(['rent', 'sale', 'short_let']).default('rent'),
  budgetMin: z.coerce.number().nonnegative().optional(),
  budgetMax: z.coerce.number().nonnegative().optional(),
  nextFollowUpAt: z.coerce.date().optional().nullable(),
  notes: z.string().trim().max(5000).optional(),
  consent: z.boolean().default(false),
});

export async function GET(request: NextRequest) {
  const authResult = await withAuth(request, ['agent']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  const stage = request.nextUrl.searchParams.get('stage');
  const listingIds = await getAgentPermissionListingIds(user.id, 'manage_leads', 'view_leads');
  const leads = await prisma.agentLead.findMany({
    where: { agentId: user.id, listingId: { in: listingIds }, ...(stage ? { stage } : {}) },
    include: { listing: { select: { id: true, title: true, address: true } }, unit: { select: { id: true, unitNumber: true } }, viewings: { orderBy: { startAt: 'asc' }, take: 1 } },
    orderBy: { updatedAt: 'desc' },
    take: 100,
  });
  return NextResponse.json({ success: true, data: leads });
}

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request, ['agent']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  try {
    const input = leadSchema.parse(await request.json());
    const assignment = await getActiveAgentAssignment(user.id, input.listingId);
    if (!assignment || !hasAgentPermission(assignment.permissions, 'manage_leads')) {
      return NextResponse.json({ error: 'Your assignment does not include lead management for this property' }, { status: 403 });
    }
    if (input.unitId) {
      const unit = await prisma.unit.findFirst({ where: { id: input.unitId, listingId: input.listingId }, select: { id: true } });
      const assignedUnitIds = Array.isArray(assignment.unitIds) ? assignment.unitIds.filter((id): id is string => typeof id === 'string') : [];
      if (!unit || (assignment.scope !== 'all' && !assignedUnitIds.includes(input.unitId))) {
        return NextResponse.json({ error: 'The selected unit is outside your assignment scope' }, { status: 403 });
      }
    }
    if(input.nextFollowUpAt){const denied=await requirePlan(user.id,'AGENT_PRO');if(denied)return denied}
    const lead = await prisma.agentLead.create({
      data: {
        agentId: user.id,
        listingId: input.listingId,
        unitId: input.unitId || null,
        name: input.name,
        email: input.email || null,
        phone: input.phone || null,
        source: input.source,
        intent: input.intent,
        budgetMin: input.budgetMin,
        budgetMax: input.budgetMax,
        nextFollowUpAt: input.nextFollowUpAt || null,
        notes: input.notes || null,
        consent: input.consent,
      },
      include: { listing: { select: { id: true, title: true, address: true } } },
    });
    return NextResponse.json({ success: true, data: lead }, { status: 201 });
  } catch (error) {
    const limitResponse = quotaError(error);
    if (limitResponse) return limitResponse;
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Invalid lead details', details: error.flatten() }, { status: 400 });
    console.error('Agent lead create error:', error);
    return NextResponse.json({ error: 'Unable to create lead' }, { status: 500 });
  }
}
