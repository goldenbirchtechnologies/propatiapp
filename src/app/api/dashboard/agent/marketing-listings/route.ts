import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { ListingType } from '@prisma/client';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import {
  ACTIVE_MARKETING_LISTING_STATUSES,
  isEligiblePropertySourceStatus,
} from '@/lib/agent-listing-eligibility';
import { prisma } from '@/lib/prisma';

const createMarketingListingSchema = z.object({
  sourceListingId: z.string().min(1),
  title: z.string().trim().min(5).max(160),
  description: z.string().trim().max(5000).optional().nullable(),
  unitIds: z.array(z.string()).default([]),
});

function permissionsFor(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function unitIdsFor(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

export async function GET(request: NextRequest) {
  const authResult = await withAuth(request, ['agent']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  const listings = await prisma.marketingListing.findMany({
    where: { agentId: user.id },
    include: {
      sourceListing: { select: { id: true, title: true, address: true, price: true, pricePeriod: true } },
      assignment: { select: { id: true, scope: true, permissions: true } },
    },
    orderBy: { updatedAt: 'desc' },
  });

  return NextResponse.json({ success: true, data: listings });
}

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request, ['agent']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const input = createMarketingListingSchema.parse(await request.json());
    const now = new Date();

    const assignment = await prisma.agentAssignment.findFirst({
      where: {
        agentId: user.id,
        listingId: input.sourceListingId,
        status: 'active',
        OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: now } }],
        AND: [{ OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: now } }] }],
      },
      include: {
        listing: {
          include: {
            units: { select: { id: true, listingType: true, occupancy: true, status: true } },
          },
        },
      },
    });

    if (!assignment) {
      return NextResponse.json({ error: 'You do not have an active assignment for this property' }, { status: 403 });
    }

    const permissions = permissionsFor(assignment.permissions);
    if (!permissions.includes('create_marketing_listing')) {
      return NextResponse.json({ error: 'Your assignment does not include listing creation' }, { status: 403 });
    }

    if (!isEligiblePropertySourceStatus(String(assignment.listing.status))) {
      return NextResponse.json({ error: 'This property is not currently eligible for a marketplace listing' }, { status: 409 });
    }

    const assignedUnitIds = unitIdsFor(assignment.unitIds);
    const selectedUnitIds = input.unitIds.length > 0 ? input.unitIds : assignedUnitIds;
    const allowedUnitIds = assignment.scope === 'all'
      ? assignment.listing.units.map((unit) => unit.id)
      : assignedUnitIds;

    if (selectedUnitIds.some((unitId) => !allowedUnitIds.includes(unitId))) {
      return NextResponse.json({ error: 'One or more selected units are outside your assignment scope' }, { status: 403 });
    }

    const selectedUnits = assignment.listing.units.filter((unit) => selectedUnitIds.includes(unit.id));
    const unavailableUnit = selectedUnits.find((unit) => unit.occupancy !== 'VACANT' || String(unit.status).toLowerCase() !== 'available');
    if (unavailableUnit) {
      return NextResponse.json({ error: 'Unavailable units cannot be advertised as available' }, { status: 409 });
    }

    const activeMarketingListings = await prisma.marketingListing.findMany({
      where: {
        sourceListingId: assignment.listingId,
        listingType: assignment.listing.listingType,
        status: { in: [...ACTIVE_MARKETING_LISTING_STATUSES] },
      },
      select: { id: true, unitIds: true },
    });
    const conflict = activeMarketingListings.find((listing) => {
      const existingUnitIds = unitIdsFor(listing.unitIds);
      return selectedUnitIds.length === 0 || existingUnitIds.length === 0 || existingUnitIds.some((id) => selectedUnitIds.includes(id));
    });
    if (conflict) {
      return NextResponse.json({ error: 'An active marketing listing already covers this property or unit' }, { status: 409 });
    }

    const canPublish = permissions.includes('publish_listing') || permissions.includes('publish_listings');
    const status = canPublish ? 'published' : 'draft';
    const approvalStatus = canPublish ? 'approved' : 'pending';
    const marketingListing = await prisma.marketingListing.create({
      data: {
        sourceListingId: assignment.listingId,
        ownerId: assignment.listing.ownerId,
        agentId: user.id,
        assignmentId: assignment.id,
        title: input.title,
        description: input.description || assignment.listing.description,
        listingType: assignment.listing.listingType as ListingType,
        price: assignment.listing.price,
        pricePeriod: assignment.listing.pricePeriod,
        unitIds: selectedUnitIds,
        status,
        approvalStatus,
        publishedAt: canPublish ? now : null,
        slug: `${input.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90)}-${randomBytes(5).toString('hex')}`,
      },
      include: {
        sourceListing: { select: { id: true, title: true, address: true } },
      },
    });

    return NextResponse.json({ success: true, data: marketingListing }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid listing details', details: error.flatten() }, { status: 400 });
    }
    console.error('Agent marketing listing create error:', error);
    return NextResponse.json({ error: 'Unable to create marketing listing' }, { status: 500 });
  }
}
