import { quotaError } from '@/lib/plans';
import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { ListingType, Prisma } from '@prisma/client';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import {
  ACTIVE_MARKETING_LISTING_STATUSES,
  isEligiblePropertySourceStatus,
} from '@/lib/agent-listing-eligibility';
import {
  canCreateMarketplaceListing,
  canPublishMarketplaceListing,
} from '@/lib/agent-permissions';
import { prisma } from '@/lib/prisma';

const createMarketingListingSchema = z
  .object({
    sourceListingId: z.string().min(1).nullable().optional(),
    propertyId: z.string().min(1).nullable().optional(),
    title: z.string().trim().min(5).max(160),
    description: z.string().trim().max(5000).optional().nullable(),
    unitIds: z.array(z.string()).default([]),
    price: z.coerce.number().positive().optional(),
    pricePeriod: z.enum(['month', 'year', 'night', 'total']).optional(),
  })
  .superRefine((value, ctx) => {
    if (!value.sourceListingId && !value.propertyId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['sourceListingId'],
        message: 'A source listing or property is required',
      });
    }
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

    const activeWindow = {
      status: 'active',
      OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: now } }],
      AND: [{ OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: now } }] }],
    };
    const [listingAssignment, propertyAssignment] = await Promise.all([
      input.sourceListingId
        ? prisma.agentAssignment.findFirst({
            where: {
              agentId: user.id,
              listingId: input.sourceListingId,
              ...activeWindow,
            },
            include: {
              listing: {
                include: {
                  units: {
                    select: {
                      id: true,
                      listingType: true,
                      occupancy: true,
                      status: true,
                    },
                  },
                },
              },
            },
          })
        : null,
      input.propertyId
        ? prisma.agentPropertyAssignment.findFirst({
            where: { agentId: user.id, propertyId: input.propertyId, ...activeWindow },
            include: {
              property: {
                include: {
                  listings: {
                    select: { id: true, status: true },
                    orderBy: { createdAt: 'desc' },
                  },
                  spaces: {
                    select: {
                      id: true,
                      operationalStatus: true,
                      currentTenantId: true,
                    },
                  },
                },
              },
            },
          })
        : null,
    ]);

    if (!listingAssignment && !propertyAssignment) {
      return NextResponse.json({ error: 'You do not have an active assignment for this property' }, { status: 403 });
    }

    const permissions = permissionsFor(
      listingAssignment?.permissions ?? propertyAssignment?.permissions,
    );
    if (!canCreateMarketplaceListing(permissions)) {
      return NextResponse.json({ error: 'Your assignment does not include listing publishing' }, { status: 403 });
    }

    const sourceListing = listingAssignment?.listing
      ?? (input.sourceListingId
        ? await prisma.listing.findFirst({
            where: {
              id: input.sourceListingId,
              ...(propertyAssignment
                ? {
                    OR: [
                      { propertyId: propertyAssignment.propertyId },
                      { space: { propertyId: propertyAssignment.propertyId } },
                    ],
                  }
                : {}),
            },
            include: {
              units: {
                select: {
                  id: true,
                  listingType: true,
                  occupancy: true,
                  status: true,
                },
              },
            },
          })
        : null);

    if (input.sourceListingId && !sourceListing) {
      return NextResponse.json({ error: 'The selected source listing is not in your assignment' }, { status: 403 });
    }
    if (sourceListing && !isEligiblePropertySourceStatus(String(sourceListing.status))) {
      return NextResponse.json({ error: 'This property is not currently eligible for a marketplace listing' }, { status: 409 });
    }
    if (
      propertyAssignment
      && !isEligiblePropertySourceStatus(propertyAssignment.property.onboardingStatus)
    ) {
      return NextResponse.json({ error: 'This property is not currently eligible for a marketplace listing' }, { status: 409 });
    }

    const assignedUnitIds = unitIdsFor(
      listingAssignment?.unitIds ?? propertyAssignment?.unitIds,
    );
    const selectedUnitIds = input.unitIds.length > 0 ? input.unitIds : assignedUnitIds;
    const allowedUnitIds = propertyAssignment
      ? [
          ...propertyAssignment.property.spaces.map((space) => space.id),
          ...(sourceListing?.units.map((unit) => unit.id) ?? []),
        ]
      : listingAssignment?.scope === 'all'
        ? listingAssignment.listing.units.map((unit) => unit.id)
        : assignedUnitIds;

    if (selectedUnitIds.some((unitId) => !allowedUnitIds.includes(unitId))) {
      return NextResponse.json({ error: 'One or more selected units are outside your assignment scope' }, { status: 403 });
    }

    const [selectedUnits, selectedSpaces] = await Promise.all([
      sourceListing && selectedUnitIds.length
        ? prisma.unit.findMany({
            where: { id: { in: selectedUnitIds }, listingId: sourceListing.id },
            select: { id: true, occupancy: true, status: true },
          })
        : Promise.resolve([]),
      propertyAssignment && selectedUnitIds.length
        ? prisma.space.findMany({
            where: {
              id: { in: selectedUnitIds },
              propertyId: propertyAssignment.propertyId,
            },
            select: {
              id: true,
              operationalStatus: true,
              currentTenantId: true,
            },
          })
        : Promise.resolve([]),
    ]);
    const unavailableUnit =
      selectedUnits.find(
        (unit) =>
          unit.occupancy !== 'VACANT' ||
          String(unit.status).toLowerCase() !== 'available',
      ) ??
      selectedSpaces.find(
        (space) =>
          space.operationalStatus !== 'available' || Boolean(space.currentTenantId),
      );
    if (unavailableUnit) {
      return NextResponse.json({ error: 'Unavailable units cannot be advertised as available' }, { status: 409 });
    }

    const propertyId =
      propertyAssignment?.propertyId ?? sourceListing?.propertyId ?? null;
    const activeMarketingListings = await prisma.marketingListing.findMany({
      where: {
        status: { in: [...ACTIVE_MARKETING_LISTING_STATUSES] },
        ...(propertyId
          ? { sourceListing: { propertyId } }
          : sourceListing
            ? { sourceListingId: sourceListing.id }
            : {}),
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

    const canPublish = canPublishMarketplaceListing(permissions);
    const status = canPublish ? 'published' : 'draft';
    const approvalStatus = canPublish ? 'approved' : 'pending';
    const marketingListing = await prisma.$transaction(async (tx) => {
      let resolvedSource = sourceListing;
      if (!resolvedSource) {
        if (!propertyAssignment) {
          throw new Error('A property assignment is required to create the source listing');
        }
        if (!input.price || !input.pricePeriod) {
          throw new Error('Set the advertised price and billing period before publishing this property');
        }
        resolvedSource = await tx.listing.create({
          data: {
            ownerId: propertyAssignment.property.ownerId,
            agentId: user.id,
            title: propertyAssignment.property.name,
            description: propertyAssignment.property.description,
            listingType: 'rent',
            address: propertyAssignment.property.address,
            area: propertyAssignment.property.city,
            state: propertyAssignment.property.state,
            city: propertyAssignment.property.city,
            price: input.price,
            pricePeriod: input.pricePeriod,
            status: 'draft',
            propertyId: propertyAssignment.propertyId,
          },
          include: {
            units: {
              select: {
                id: true,
                listingType: true,
                occupancy: true,
                status: true,
              },
            },
          },
        });
      }

      const assignment = listingAssignment ?? await tx.agentAssignment.upsert({
        where: {
          agentId_listingId: {
            agentId: user.id,
            listingId: resolvedSource.id,
          },
        },
        create: {
          inviteId: propertyAssignment!.inviteId,
          agentId: user.id,
          listingId: resolvedSource.id,
          permissions,
          scope: propertyAssignment!.scope,
          status: 'active',
          unitIds: assignedUnitIds,
          effectiveFrom: propertyAssignment!.effectiveFrom,
          effectiveUntil: propertyAssignment!.effectiveUntil,
          acceptedAt: propertyAssignment!.acceptedAt,
          commissionTerms: propertyAssignment!.commissionTerms as Prisma.InputJsonValue,
        },
        update: {
          inviteId: propertyAssignment!.inviteId,
          permissions,
          scope: propertyAssignment!.scope,
          status: 'active',
          unitIds: assignedUnitIds,
          effectiveFrom: propertyAssignment!.effectiveFrom,
          effectiveUntil: propertyAssignment!.effectiveUntil,
          acceptedAt: propertyAssignment!.acceptedAt,
          revokedAt: null,
          revokedBy: null,
          commissionTerms: propertyAssignment!.commissionTerms as Prisma.InputJsonValue,
        },
      });

      return tx.marketingListing.create({
        data: {
          sourceListingId: resolvedSource.id,
          ownerId: resolvedSource.ownerId,
          agentId: user.id,
          assignmentId: assignment.id,
          title: input.title,
          description: input.description || resolvedSource.description,
          listingType: resolvedSource.listingType as ListingType,
          price: resolvedSource.price,
          pricePeriod: resolvedSource.pricePeriod,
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
    });

    return NextResponse.json({ success: true, data: marketingListing }, { status: 201 });
  } catch (error) {
    const limitResponse = quotaError(error);
    if (limitResponse) return limitResponse;
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid listing details', details: error.flatten() }, { status: 400 });
    }
    console.error('Agent marketing listing create error:', error);
    const message = error instanceof Error ? error.message : '';
    if (message.includes('Set the advertised price')) {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    return NextResponse.json({ error: 'Unable to create marketing listing' }, { status: 500 });
  }
}
