import { NextRequest, NextResponse } from 'next/server';
import { PropertyType } from '@prisma/client';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { getOrgPropertyAccess } from '@/lib/org-property-access';
import { prisma } from '@/lib/prisma';

const unitSchema = z.object({
  unitNumber: z.string().trim().min(1).max(40),
  floor: z.number().int().min(-10).max(200).optional(),
  type: z.enum(['apartment', 'house', 'duplex', 'land', 'office', 'shop', 'warehouse']).default('apartment'),
  unitCategory: z.string().trim().min(2).max(80).default('apartment'),
  bedrooms: z.number().int().min(0).max(50).default(1),
  bathrooms: z.number().int().min(0).max(50).default(1),
  sizeSqm: z.number().positive().max(100000).optional(),
  rent: z.number().nonnegative().default(0),
  cautionDeposit: z.number().nonnegative().optional(),
  serviceCharge: z.number().nonnegative().optional(),
  availability: z.enum(['available', 'reserved', 'unavailable', 'maintenance']).default('available'),
});

const payloadSchema = z.object({
  units: z.array(unitSchema).min(1).max(5000),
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

  try {
    const parsed = payloadSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please correct the unit details.', details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const building = await prisma.building.findFirst({
      where: { id: buildingId, organizationId: id },
      select: { id: true, name: true, estateListingId: true },
    });
    if (!building) {
      return NextResponse.json({ error: 'Building not found' }, { status: 404 });
    }

    const seen = new Set<string>();
    for (const unit of parsed.data.units) {
      const key = unit.unitNumber.toLowerCase();
      if (seen.has(key)) {
        return NextResponse.json(
          { error: `Unit ${unit.unitNumber} appears more than once.` },
          { status: 400 },
        );
      }
      seen.add(key);
    }

    const existing = await prisma.unit.findMany({
      where: {
        buildingId,
        unitNumber: { in: parsed.data.units.map((unit) => unit.unitNumber) },
      },
      select: { unitNumber: true },
    });
    if (existing.length > 0) {
      return NextResponse.json(
        {
          error: 'Some unit numbers already exist in this building.',
          duplicates: existing.map((unit) => unit.unitNumber),
        },
        { status: 409 },
      );
    }

    if (access.org.maxUnits > 0) {
      const count = await prisma.unit.count({ where: { organizationId: id } });
      if (count + parsed.data.units.length > access.org.maxUnits) {
        return NextResponse.json(
          { error: `This would exceed the plan limit of ${access.org.maxUnits} units.` },
          { status: 400 },
        );
      }
    }

    const created = await prisma.$transaction(async (tx) => {
      const units = [];
      for (const unit of parsed.data.units) {
        units.push(await tx.unit.create({
          data: {
            organizationId: id,
            buildingId,
            buildingName: building.name,
            listingId: building.estateListingId,
            unitNumber: unit.unitNumber,
            floor: unit.floor,
            type: unit.type as PropertyType,
            unitCategory: unit.unitCategory,
            rentalArrangement: 'long_term',
            listingMethod: 'single_unit',
            occupancyModel: 'long_term',
            occupancyState: unit.availability === 'available' ? 'vacant' : unit.availability,
            bedrooms: unit.bedrooms,
            bathrooms: unit.bathrooms,
            sizeSqm: unit.sizeSqm,
            rent: unit.rent,
            cautionDeposit: unit.cautionDeposit,
            serviceCharge: unit.serviceCharge,
            listingType: 'rent',
            status: unit.availability === 'maintenance'
              ? 'MAINTENANCE'
              : unit.availability === 'unavailable'
                ? 'UNAVAILABLE'
                : 'AVAILABLE',
            occupancy: 'VACANT',
            isListed: false,
          },
        }));
      }

      await tx.buildingActivity.create({
        data: {
          buildingId,
          actorId: auth.user.id,
          action: 'units.created',
          summary: `${units.length} unit${units.length === 1 ? '' : 's'} were registered in ${building.name}.`,
          metadata: { unitNumbers: units.map((unit) => unit.unitNumber) },
        },
      });
      return units;
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error) {
    console.error('Building units POST error:', error);
    if ((error as { code?: string })?.code === 'P2002') {
      return NextResponse.json(
        { error: 'One or more unit numbers already exist in this building.' },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: 'Could not register these units.' }, { status: 500 });
  }
}
