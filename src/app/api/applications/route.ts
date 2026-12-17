import { quotaError } from '@/lib/plans';
import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { assertOnboarded } from '@/lib/onboarding/guard';
import { notifyRentalApplication } from '@/lib/email/rental-application';
import { prisma } from '@/lib/prisma';
import { managedListingWhere } from '@/lib/org-scope';
import { z } from 'zod';
import {
  getAgentPropertyPermissionListingIds,
  hasAgentPermission,
} from '@/lib/agent-access';

const listQuery = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  status: z.enum(['pending', 'under_review', 'accepted', 'rejected', 'withdrawn']).optional(),
  listingId: z.string().optional(),
});

const createBody = z.object({
  listingId: z.string().min(1),
  message: z.string().optional(),
});

export async function GET(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const searchParams = request.nextUrl.searchParams;
    const params = Object.fromEntries(searchParams.entries());
    const { page, limit, status, listingId } = listQuery.parse(params);

    const skip = (page - 1) * limit;
    const take = limit;
    const where: Record<string, unknown> = {};

    if (user.role === 'tenant') {
      where.tenantId = user.id;
    } else if (user.role === 'landlord') {
      where.landlordId = user.id;
    } else if (user.role === 'estate_manager') {
      where.listing = await managedListingWhere(user.id);
    } else if (user.role === 'agent') {
      const now = new Date();
      const assignments = await prisma.agentAssignment.findMany({
        where: {
          agentId: user.id,
          status: 'active',
          OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: now } }],
          AND: [{ OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: now } }] }],
        },
        select: { listingId: true, permissions: true },
      });
      const listingIds = assignments
        .filter((assignment) =>
          hasAgentPermission(
            assignment.permissions,
            'view_applications',
            'add_screening_notes',
            'recommend_application_decision',
          ),
        )
        .map((assignment) => assignment.listingId);
      const propertyListingIds = await getAgentPropertyPermissionListingIds(
        user.id,
        'view_applications',
        'add_screening_notes',
        'recommend_application_decision',
      );
      listingIds.push(...propertyListingIds);
      where.listingId = listingId && listingIds.includes(listingId) ? listingId : { in: listingIds };
    } else if (user.role !== 'admin') {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    if (status) where.status = status;
    if (listingId) where.listingId = listingId;

    const [applications, total] = await Promise.all([
      prisma.application.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: {
          listing: {
            select: {
              id: true,
              title: true,
              address: true,
              area: true,
              state: true,
              price: true,
              pricePeriod: true,
              listingType: true,
              images: { where: { isCover: true }, take: 1, select: { url: true } },
            },
          },
          landlord: { select: { id: true, fullName: true, email: true } },
          tenant: { select: { id: true, fullName: true, email: true } },
        },
      }),
      prisma.application.count({ where }),
    ]);

    const serialized = applications.map((app) => ({
      ...app,
      listing: {
        ...app.listing,
        price: app.listing?.price ? app.listing.price.toString() : '0',
      },
      screeningStatus: (app as any).screeningStatus || {},
      guarantorData: (app as any).guarantorData || {},
      applicantDocuments: (app as any).applicantDocuments || [],
    }));

    return NextResponse.json({
      success: true,
      data: serialized,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    console.error('applications GET error:', error);
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ error: 'Invalid query parameters' }, { status: 400 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request, ['tenant', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  const gate = await assertOnboarded(user);
  if (gate) return gate;

  try {
    const body = await request.json();
    const { listingId, message } = createBody.parse(body);

    const application = await prisma.$transaction(async (tx) => {
      // Serialize the duplicate check and insert across concurrent submissions.
      await tx.$queryRaw`SELECT id FROM listings WHERE id = ${listingId} FOR UPDATE`;
      const listing = await tx.listing.findUnique({
        where: { id: listingId },
        select: { ownerId: true, status: true, listingType: true },
      });
      if (!listing) return NextResponse.json({ error: 'Listing not found' }, { status: 404 });
      if (listing.status !== 'active') return NextResponse.json({ error: 'Listing not available' }, { status: 400 });
      if (listing.listingType !== 'rent') return NextResponse.json({ error: 'Rental applications are only available for rental listings' }, { status: 400 });
      const existing = await tx.application.findFirst({
        where: { listingId, tenantId: user.id, status: { not: 'withdrawn' } },
        select: { id: true },
      });
      if (existing) return NextResponse.json({ error: 'Application already exists' }, { status: 409 });
      return tx.application.create({
        data: {
          listingId,
          tenantId: user.id,
          landlordId: listing.ownerId,
          message: message || null,
          status: 'pending',
        },
        include: {
          listing: {
            select: {
              id: true,
              title: true,
              address: true,
              price: true,
              pricePeriod: true,
              listingType: true,
              images: { where: { isCover: true }, take: 1, select: { url: true } },
            },
          },
          tenant: { select: { id: true, fullName: true, email: true, avatarUrl: true } },
          landlord: { select: { id: true, fullName: true, email: true } },
        },
      });
    });
    if (application instanceof NextResponse) return application;
    await notifyRentalApplication(application);

    return NextResponse.json(
      {
        success: true,
        data: {
          ...application,
          listing: {
            ...application.listing,
            price: application.listing.price.toString(),
          },
        },
      },
      { status: 201 }
    );
  } catch (error) {
    const limitResponse = quotaError(error);
    if (limitResponse) return limitResponse;
    console.error('applications POST error:', error);
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
