import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { getOrgPropertyAccess } from '@/lib/org-property-access';
import { canAccessOrgMaintenance } from '@/lib/facility/org-access';
import { prisma } from '@/lib/prisma';

const inspectionSchema = z.object({
  unitId: z.string().min(1).optional(),
  title: z.string().trim().min(3).max(160),
  inspectionType: z.enum(['move_in', 'routine', 'move_out', 'maintenance', 'condition']).default('routine'),
  conditionRating: z.enum(['new', 'excellent', 'good', 'fair', 'poor']).nullable().optional(),
  scheduledFor: z.string().datetime().optional(),
  inspectorName: z.string().trim().max(160).optional(),
  notes: z.string().trim().max(3000).optional(),
  checklist: z.array(z.object({ item: z.string().trim().min(1).max(200), result: z.enum(['pending', 'pass', 'attention', 'fail', 'not_applicable']).default('pending'), notes: z.string().trim().max(500).optional() })).max(100).optional(),
  findings: z.array(z.object({ title: z.string().trim().min(1).max(200), details: z.string().trim().max(1000).optional(), severity: z.enum(['low', 'medium', 'high', 'critical']).default('medium') })).max(100).optional(),
  photos: z.array(z.string().url()).max(30).optional(),
  followUpAt: z.string().datetime().nullable().optional(),
  status: z.enum(['scheduled', 'in_progress', 'completed', 'cancelled']).default('scheduled'),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; buildingId: string }> },
) {
  const auth = await withAuth(request, ['estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const { id, buildingId } = await params;
  const building = await prisma.building.findFirst({
    where: { id: buildingId, organizationId: id },
    select: { id: true, name: true, estateListingId: true },
  });
  if (!building) {
    return NextResponse.json({ error: 'Building not found' }, { status: 404 });
  }
  const access = await getOrgPropertyAccess(auth.user, id, 'manage');
  const maintenanceAccess = auth.user.role === 'estate_manager'
    ? await canAccessOrgMaintenance(auth.user.id, id, building.estateListingId, 'update')
    : false;
  if (!access.allowed && !maintenanceAccess) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  try {
    const parsed = inspectionSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please correct the inspection details.', details: parsed.error.flatten() },
        { status: 400 },
      );
    }
    if (parsed.data.unitId && !await prisma.unit.findFirst({ where: { id: parsed.data.unitId, buildingId, organizationId: id }, select: { id: true } })) return NextResponse.json({ error: 'Unit not found in this building.' }, { status: 400 });

    const inspection = await prisma.$transaction(async (tx) => {
      const created = await tx.buildingInspection.create({
        data: {
          buildingId,
          unitId: parsed.data.unitId,
          title: parsed.data.title,
          inspectionType: parsed.data.inspectionType,
          conditionRating: parsed.data.conditionRating,
          scheduledFor: parsed.data.scheduledFor ? new Date(parsed.data.scheduledFor) : null,
          completedAt: parsed.data.status === 'completed' ? new Date() : null,
          inspectorName: parsed.data.inspectorName,
          notes: parsed.data.notes,
          checklist: parsed.data.checklist,
          findings: parsed.data.findings,
          photos: parsed.data.photos ?? [],
          followUpAt: parsed.data.followUpAt ? new Date(parsed.data.followUpAt) : null,
          status: parsed.data.status,
          createdById: auth.user.id,
        },
      });
      await tx.buildingActivity.create({
        data: {
          buildingId,
          actorId: auth.user.id,
          action: 'inspection.recorded',
          summary: `${parsed.data.title} was recorded for ${building.name}.`,
          metadata: { inspectionId: created.id, ...(created.unitId ? { unitId: created.unitId } : {}) },
        },
      });
      return created;
    });

    return NextResponse.json({ success: true, data: inspection }, { status: 201 });
  } catch (error) {
    console.error('Building inspection POST error:', error);
    return NextResponse.json({ error: 'Could not record this inspection.' }, { status: 500 });
  }
}

const updateSchema = z.object({
  inspectionId: z.string().min(1),
  status: z.enum(['scheduled', 'in_progress', 'completed', 'cancelled']),
  notes: z.string().trim().max(3000).optional(),
  conditionRating: z.enum(['new', 'excellent', 'good', 'fair', 'poor']).nullable().optional(),
  checklist: z.array(z.object({ item: z.string().trim().min(1).max(200), result: z.enum(['pending', 'pass', 'attention', 'fail', 'not_applicable']), notes: z.string().trim().max(500).optional() })).max(100).optional(),
  findings: z.array(z.object({ title: z.string().trim().min(1).max(200), details: z.string().trim().max(1000).optional(), severity: z.enum(['low', 'medium', 'high', 'critical']) })).max(100).optional(),
  photos: z.array(z.string().url()).max(30).optional(),
  followUpAt: z.string().datetime().nullable().optional(),
});

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string; buildingId: string }> }) {
  const auth = await withAuth(request, ['estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const { id, buildingId } = await params;
  const building = await prisma.building.findFirst({ where: { id: buildingId, organizationId: id }, select: { id: true, estateListingId: true } });
  if (!building) return NextResponse.json({ error: 'Building not found.' }, { status: 404 });
  const access = await getOrgPropertyAccess(auth.user, id, 'manage');
  const maintenanceAccess = auth.user.role === 'estate_manager'
    ? await canAccessOrgMaintenance(auth.user.id, id, building.estateListingId, 'update')
    : false;
  if (!access.allowed && !maintenanceAccess) return NextResponse.json({ error: access.error }, { status: access.status });
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Check the inspection update.' }, { status: 400 });
  const record = await prisma.buildingInspection.findFirst({ where: { id: parsed.data.inspectionId, buildingId, building: { organizationId: id } }, select: { id: true, unitId: true, title: true } });
  if (!record) return NextResponse.json({ error: 'Inspection not found.' }, { status: 404 });
  const inspection = await prisma.$transaction(async (tx) => {
    const updated = await tx.buildingInspection.update({ where: { id: record.id }, data: {
      status: parsed.data.status,
      ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
      ...(parsed.data.conditionRating !== undefined ? { conditionRating: parsed.data.conditionRating } : {}),
      ...(parsed.data.checklist !== undefined ? { checklist: parsed.data.checklist } : {}),
      ...(parsed.data.findings !== undefined ? { findings: parsed.data.findings } : {}),
      ...(parsed.data.photos !== undefined ? { photos: parsed.data.photos } : {}),
      ...(parsed.data.followUpAt !== undefined ? { followUpAt: parsed.data.followUpAt ? new Date(parsed.data.followUpAt) : null } : {}),
      completedAt: parsed.data.status === 'completed' ? new Date() : null,
    } });
    await tx.buildingActivity.create({ data: { buildingId, actorId: auth.user.id, action: 'inspection.updated', summary: `${record.title} was marked ${parsed.data.status.replaceAll('_', ' ')}.`, metadata: { inspectionId: record.id, ...(record.unitId ? { unitId: record.unitId } : {}) } } });
    return updated;
  });
  return NextResponse.json({ success: true, data: inspection });
}
