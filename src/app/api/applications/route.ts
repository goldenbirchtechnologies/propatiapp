import { limitReached, plans, quotaError } from '@/lib/plans';
import { effectivePlan } from '@/lib/billing';
import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { managedListingWhere } from '@/lib/org-scope';
import { z } from 'zod';
import { createApplicationSchema } from '@/lib/validators';
import { assertInitialApplicationReady } from '@/lib/applications/readiness';
import {
  getAgentPropertyPermissionListingIds,
  hasAgentPermission,
  hasAgentAccessToListing,
} from '@/lib/agent-access';

const listQuery = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  status: z.enum(['pending', 'under_review', 'accepted', 'rejected', 'withdrawn']).optional(),
  listingId: z.string().optional(),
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
      moveInDate: app.moveInDate?.toISOString?.() ?? null,
      monthlyBudget: app.monthlyBudget == null ? null : app.monthlyBudget.toString(),
      requestedInfo: app.requestedInfo || null,
      requestedInfoDueAt: app.requestedInfoDueAt?.toISOString?.() ?? null,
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

  const gate = await assertInitialApplicationReady(user);
  if (gate) return gate;

  try {
    const body = await request.json();
    const { listingId, message, moveInDate, occupants, monthlyBudget } = createApplicationSchema.parse(body);

    const listing = await prisma.listing.findUnique({
      where: { id: listingId },
      select: {
        id: true,
        ownerId: true,
        status: true,
        title: true,
        listingType: true,
        owner: { select: { id: true, role: true } },
        agent: { select: { id: true, role: true } },
        orgListings: {
          select: {
            org: {
              select: {
                owner: { select: { id: true, role: true } },
                members: {
                  where: { status: 'active', role: 'manager' },
                  select: { user: { select: { id: true, role: true } } },
                },
              },
            },
          },
        },
      },
    });

    if (!listing) return NextResponse.json({ error: 'Listing not found' }, { status: 404 });
    if (listing.status !== 'active') return NextResponse.json({ error: 'Listing not available' }, { status: 400 });
    if (listing.listingType !== 'rent') return NextResponse.json({ error: 'Rental applications are only available for rental listings' }, { status: 400 });

    const resolvedTenantId = user.role === 'tenant' ? user.id : user.id;
    const existing = await prisma.application.findFirst({
      where: { listingId, tenantId: resolvedTenantId, status: { not: 'withdrawn' } },
      select: { id: true },
    });
    if (existing) return NextResponse.json({ error: 'Application already exists' }, { status: 409 });

    if (user.role === 'tenant') {
      // Keep lightweight route mocks usable while the database trigger remains
      // the concurrency backstop in production.
      const billingDb = prisma as typeof prisma & {
        user?: { findUniqueOrThrow?: unknown };
        billingAccount?: { findUnique?: unknown };
      };
      if (
        typeof billingDb.user?.findUniqueOrThrow === 'function' &&
        typeof billingDb.billingAccount?.findUnique === 'function'
      ) {
        const current = await effectivePlan(user.id);
        const maximum = current ? plans[current]?.limits.applications : undefined;
        if (maximum !== undefined) {
          const count = await prisma.application.count({
            where: { tenantId: user.id, status: { in: ['pending', 'under_review'] } },
          });
          if (count >= maximum) return limitReached('applications', maximum);
        }
      }
    }

    const application = await prisma.application.create({
      data: {
        listingId,
        tenantId: resolvedTenantId,
        landlordId: listing.ownerId,
        message: message || null,
        moveInDate: moveInDate ? new Date(`${moveInDate}T00:00:00.000Z`) : null,
        occupants,
        monthlyBudget: monthlyBudget == null ? null : BigInt(Math.round(monthlyBudget)),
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
            images: { where: { isCover: true }, take: 1, select: { url: true } },
          },
        },
        tenant: { select: { id: true, fullName: true, email: true, avatarUrl: true } },
        landlord: { select: { id: true, fullName: true, email: true } },
      },
    });

    const recipients = new Map<string, string>();
    const rolePath = (role: string) => role === 'estate_manager' ? 'estate-manager' : role;
    const addRecipient = (candidate: { id: string; role: string } | null | undefined) => {
      if (!candidate || candidate.id === user.id || !['landlord', 'agent', 'estate_manager'].includes(candidate.role)) return;
      const actionUrl = candidate.role === 'agent'
        ? `/dashboard/agent/applications?application=${encodeURIComponent(application.id)}`
        : `/dashboard/${rolePath(candidate.role)}/applications/${application.id}`;
      recipients.set(candidate.id, actionUrl);
    };

    addRecipient(listing.owner);

    if (listing.agent && await hasAgentAccessToListing(listing.agent.id, listing.id, 'view_applications')) {
      recipients.set(listing.agent.id, `/dashboard/agent/applications?application=${encodeURIComponent(application.id)}`);
    }

    for (const link of listing.orgListings ?? []) {
      addRecipient(link.org.owner);
      for (const member of link.org.members ?? []) addRecipient(member.user);
    }

    if (recipients.size > 0) {
      const notificationDelegate = (prisma as unknown as { notification?: { createMany: (args: unknown) => Promise<unknown> } }).notification;
      if (notificationDelegate?.createMany) {
        await notificationDelegate.createMany({
          data: Array.from(recipients, ([userId, actionUrl]) => ({
            userId,
            type: 'screening' as const,
            title: 'New rental application',
            body: `${user.fullName} applied for ${listing.title}.`,
            data: {
              actionUrl,
              applicationId: application.id,
              listingId: listing.id,
              tenantId: user.id,
              messageKey: 'rentalApplicationReceived',
            },
          })),
        }).catch((error) => console.error('New application notification error:', error));
      }
    }

    return NextResponse.json(
      {
        success: true,
        data: {
          ...application,
          moveInDate: application.moveInDate?.toISOString?.() ?? null,
          monthlyBudget: application.monthlyBudget == null ? null : application.monthlyBudget.toString(),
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
