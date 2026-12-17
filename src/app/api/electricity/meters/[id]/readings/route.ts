import { Prisma } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { getElectricityMeterScope } from '@/lib/electricity/access';
import { prisma } from '@/lib/prisma';
import { requirePlan } from '@/lib/entitlements';

export const dynamic = 'force-dynamic';

const readingSchema = z.object({
  value: z.coerce.number().finite().min(0).max(1_000_000_000),
  type: z.enum(['manual', 'opening', 'closing']),
  note: z.string().trim().max(500).optional(),
  readingAt: z.string().datetime().optional(),
});

export async function POST(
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
  let input: z.infer<typeof readingSchema>;
  try {
    input = readingSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: 'Enter a valid kWh reading and reading type' }, { status: 400 });
  }

  const scope = await getElectricityMeterScope(auth.user.id, auth.user.role);
  const meter = await prisma.electricityMeter.findFirst({ where: { id, AND: [scope] }, select: { id: true, meterNumber: true } });
  if (!meter) return NextResponse.json({ error: 'Meter not found' }, { status: 404 });

  const activeAssignment = await prisma.electricityMeterAssignment.findFirst({
    where: { meterId: id, endsAt: null },
    orderBy: { startsAt: 'desc' },
    select: { id: true, startsAt: true, openingReading: true, closingReading: true },
  });
  if (input.type !== 'manual' && !activeAssignment) {
    return NextResponse.json({ error: 'No active meter assignment is available for a move-in or move-out reading' }, { status: 409 });
  }
  if (input.type === 'opening' && activeAssignment?.openingReading != null) {
    return NextResponse.json({ error: 'An opening reading is already recorded for this assignment' }, { status: 409 });
  }
  if (input.type === 'closing' && activeAssignment?.closingReading != null) {
    return NextResponse.json({ error: 'A closing reading is already recorded for this assignment' }, { status: 409 });
  }

  const receivedAt = new Date();
  const readingAt = input.readingAt ? new Date(input.readingAt) : receivedAt;
  if (readingAt > receivedAt) return NextResponse.json({ error: 'Reading time cannot be in the future' }, { status: 400 });
  if (activeAssignment && input.type !== 'manual' && readingAt < activeAssignment.startsAt) {
    return NextResponse.json({ error: 'Reading time must be after this meter assignment began' }, { status: 400 });
  }
  try {
    const reading = await prisma.$transaction(async (tx) => {
      const created = await tx.electricityMeterReading.create({
        data: {
          meterId: id,
          value: new Prisma.Decimal(input.value),
          unit: 'kWh',
          readingType: input.type,
          quality: 'manually_entered',
          source: 'manual_entry',
          readingAt,
          receivedAt,
          manuallyEnteredById: auth.user.id,
          note: input.note || null,
        },
        select: { id: true, value: true, unit: true, readingType: true, quality: true, source: true, readingAt: true, receivedAt: true },
      });

      if (activeAssignment && input.type === 'opening') {
        await tx.electricityMeterAssignment.update({
          where: { id: activeAssignment.id },
          data: { openingReading: new Prisma.Decimal(input.value), openingReadingSource: 'manual_entry', openingReadingAt: readingAt },
        });
      }
      if (activeAssignment && input.type === 'closing') {
        await tx.electricityMeterAssignment.update({
          where: { id: activeAssignment.id },
          data: { closingReading: new Prisma.Decimal(input.value), closingReadingSource: 'manual_entry', closingReadingAt: readingAt, endsAt: readingAt },
        });
      }
      await tx.electricityAuditLog.create({
        data: {
          actorId: auth.user.id,
          action: `meter_${input.type}_reading_recorded`,
          targetType: 'electricity_meter',
          targetId: id,
          details: { readingId: created.id, source: 'manual_entry' },
        },
      });
      return created;
    });
    return NextResponse.json({ success: true, data: { ...reading, value: Number(reading.value) } }, { status: 201 });
  } catch (error) {
    console.error('Manual electricity reading save failed:', error);
    return NextResponse.json({ error: 'Unable to record this reading' }, { status: 500 });
  }
}
