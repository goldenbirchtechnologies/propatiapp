import { ElectricityAssignmentKind, Prisma } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { resolveElectricityLocation } from '@/lib/electricity/access';
import { prisma } from '@/lib/prisma';
import { requirePlan } from '@/lib/entitlements';

export const dynamic = 'force-dynamic';

const decisionSchema = z.object({ status: z.enum(['approved', 'rejected']) });

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await withAuth(request, ['landlord', 'estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  if (auth.user.role === 'estate_manager') {
    const denied = await requirePlan(auth.user.id, 'ESTATE_GROWTH');
    if (denied) return denied;
  }
  let input: z.infer<typeof decisionSchema>;
  try {
    input = decisionSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: 'Choose approve or reject' }, { status: 400 });
  }

  const meterRequest = await prisma.electricityMeterRequest.findUnique({
    where: { id },
    select: { id: true, meterNumber: true, disco: true, unitId: true, status: true },
  });
  if (!meterRequest) return NextResponse.json({ error: 'Meter request not found' }, { status: 404 });
  if (meterRequest.status !== 'pending') return NextResponse.json({ error: 'This request has already been reviewed' }, { status: 409 });
  if (!meterRequest.unitId) {
    return NextResponse.json({ error: 'This request has no verified unit relationship and needs administrator review' }, { status: 409 });
  }

  const location = await resolveElectricityLocation(auth.user.id, auth.user.role, { unitId: meterRequest.unitId }, true);
  if (!location) return NextResponse.json({ error: 'Meter request not found' }, { status: 404 });

  if (input.status === 'rejected') {
    await prisma.$transaction(async (tx) => {
      await tx.electricityMeterRequest.update({ where: { id }, data: { status: 'rejected', reviewedById: auth.user.id, reviewedAt: new Date() } });
      await tx.electricityAuditLog.create({
        data: { actorId: auth.user.id, action: 'meter_request_rejected', targetType: 'electricity_meter_request', targetId: id },
      });
    });
    return NextResponse.json({ success: true, data: { id, status: 'rejected' } });
  }

  try {
    const duplicate = await prisma.electricityMeter.findFirst({ where: { meterNumber: meterRequest.meterNumber, disco: meterRequest.disco } });
    if (duplicate) return NextResponse.json({ error: 'This meter number already exists; review the existing record' }, { status: 409 });
    const now = new Date();
    const result = await prisma.$transaction(async (tx) => {
      const meter = await tx.electricityMeter.create({
        data: {
          meterNumber: meterRequest.meterNumber,
          disco: meterRequest.disco,
          meterType: 'unknown',
          assignmentKind: ElectricityAssignmentKind.unit,
          registrationStatus: 'active',
          verificationStatus: 'pending',
          monitoringStatus: 'unavailable',
          registeredAt: now,
          registeredById: auth.user.id,
          updatedById: auth.user.id,
          propertyId: location.propertyId,
          listingId: location.listingId,
          buildingId: location.buildingId,
          unitId: location.unitId,
        },
        select: { id: true, meterNumber: true, disco: true, verificationStatus: true, monitoringStatus: true },
      });
      await tx.electricityMeterAssignment.create({
        data: {
          meterId: meter.id,
          propertyId: location.propertyId,
          listingId: location.listingId,
          buildingId: location.buildingId,
          unitId: location.unitId,
          occupantId: location.occupantId,
          assignmentKind: ElectricityAssignmentKind.unit,
          assignedById: auth.user.id,
          reason: 'Approved tenant meter registration request',
        },
      });
      await tx.electricityMeterRequest.update({
        where: { id },
        data: { status: 'completed', meterId: meter.id, reviewedById: auth.user.id, reviewedAt: now },
      });
      await tx.electricityAuditLog.create({
        data: { actorId: auth.user.id, action: 'meter_request_completed', targetType: 'electricity_meter', targetId: meter.id, details: { requestId: id } },
      });
      return meter;
    });
    return NextResponse.json({ success: true, data: { meter: result, status: 'completed' } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json({ error: 'This meter number already exists' }, { status: 409 });
    }
    console.error('Electricity meter request review failed:', error);
    return NextResponse.json({ error: 'Unable to review meter request' }, { status: 500 });
  }
}
