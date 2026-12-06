import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { getOrgPropertyAccess } from '@/lib/org-property-access';
import { prisma } from '@/lib/prisma';

const inspectionSchema = z.object({
  title: z.string().trim().min(3).max(160),
  scheduledFor: z.string().datetime().optional(),
  inspectorName: z.string().trim().max(160).optional(),
  notes: z.string().trim().max(3000).optional(),
  status: z.enum(['scheduled', 'in_progress', 'completed', 'cancelled']).default('scheduled'),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; buildingId: string }> },
) {
  const auth = await withAuth(request, ['estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const { id, buildingId } = await params;
  const access = await getOrgPropertyAccess(auth.user, id, 'manage');
  if (!access.allowed) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const building = await prisma.building.findFirst({
    where: { id: buildingId, organizationId: id },
    select: { id: true, name: true },
  });
  if (!building) {
    return NextResponse.json({ error: 'Building not found' }, { status: 404 });
  }

  try {
    const parsed = inspectionSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please correct the inspection details.', details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const inspection = await prisma.$transaction(async (tx) => {
      const created = await tx.buildingInspection.create({
        data: {
          buildingId,
          title: parsed.data.title,
          scheduledFor: parsed.data.scheduledFor ? new Date(parsed.data.scheduledFor) : null,
          completedAt: parsed.data.status === 'completed' ? new Date() : null,
          inspectorName: parsed.data.inspectorName,
          notes: parsed.data.notes,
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
          metadata: { inspectionId: created.id },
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
