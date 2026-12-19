import { quotaError } from '@/lib/plans';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { applicationReviewPermissions } from '@/lib/domains/rentals';
import { userManagesListing } from '@/lib/org-scope';
import {
  getActiveAgentAssignment,
  hasAgentAccessToListing,
} from '@/lib/agent-access';
import { hasLiteralAgentPermission } from '@/lib/agent-permissions';
import { unitListingScope } from '@/lib/unit-detail';
import { assertScreeningReadyForApproval } from '@/lib/applications/readiness';

function safeJson(value: unknown, fallback: unknown = {}) {
  if (!value) return fallback;
  if (typeof value === 'string') {
    try { return JSON.parse(value); } catch { return fallback; }
  }
  return value;
}

const requestInfoSchema = z.object({
  items: z.array(z.string().min(1).max(80)).min(1).max(12),
  message: z.string().trim().max(1000).optional(),
  dueAt: z.string().datetime().optional(),
});

function serialize(application: any) {
  const listing = application.listing || {};
  const tenant = application.tenant || {};
  return {
    ...application,
    listing: {
      ...listing,
      price: listing.price ? listing.price.toString() : '0',
    },
    tenant: {
      ...tenant,
      yearlyIncome: tenant.yearlyIncome ? tenant.yearlyIncome.toString() : null,
      createdAt: tenant.createdAt ? new Date(tenant.createdAt).toISOString() : null,
    },
    moveInDate: application.moveInDate ? new Date(application.moveInDate).toISOString() : null,
    monthlyBudget: application.monthlyBudget == null ? null : application.monthlyBudget.toString(),
    requestedInfo: safeJson(application.requestedInfo, null),
    requestedInfoDueAt: application.requestedInfoDueAt ? new Date(application.requestedInfoDueAt).toISOString() : null,
    screeningStatus: safeJson(application.screeningStatus, {}),
    guarantorData: safeJson(application.guarantorData, {}),
    applicantDocuments: Array.isArray(application.applicantDocuments)
      ? application.applicantDocuments
      : safeJson(application.applicantDocuments, []),
    createdAt: application.createdAt ? new Date(application.createdAt).toISOString() : null,
    reviewedAt: application.reviewedAt ? new Date(application.reviewedAt).toISOString() : null,
  };
}


export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  const { id } = await params;

  try {
    const application = await prisma.application.findUnique({
      where: { id },
      include: {
        listing: { select: { id: true, title: true, description: true, address: true, area: true, state: true, price: true, pricePeriod: true, listingType: true, status: true, amenities: true, propertyType: true, images: { where: { isCover: true }, take: 5, select: { url: true } } } },
        tenant: { select: { id: true, fullName: true, email: true, phone: true, avatarUrl: true, employmentStatus: true, employerName: true, jobTitle: true, yearlyIncome: true, profileBio: true, idVerified: true, ninVerified: true, createdAt: true } },
        landlord: { select: { id: true, fullName: true, email: true } },
      },
    });

    if (!application) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const agentCanReview = user.role === 'agent'
      ? await hasAgentAccessToListing(
          user.id,
          (application as any).listingId,
          ...applicationReviewPermissions,
        )
      : false;
    if ((application as any).landlordId !== user.id && (application as any).tenantId !== user.id && user.role !== 'admin' && !agentCanReview) {
      if (user.role !== 'estate_manager' || !(await userManagesListing(user.id, (application as any).listingId))) {
        return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
      }
    }

    return NextResponse.json({ success: true, data: serialize(application) });
  } catch (error) {
    console.error('applications/[id] GET error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  const { id } = await params;

  try {
    const existing: any = await prisma.application.findUnique({
      where: { id },
      select: {
        id: true,
        landlordId: true,
        tenantId: true,
        status: true,
        listingId: true,
        listing: { select: { title: true } },
        tenant: { select: { fullName: true } },
      },
    });

    if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const agentAssignment = user.role === 'agent' ? await getActiveAgentAssignment(user.id, existing.listingId) : null;
    const agentCanWrite = !!agentAssignment && hasLiteralAgentPermission(agentAssignment.permissions, 'add_screening_notes', 'recommend_application_decision');
    if (user.role !== 'admin' && existing.landlordId !== user.id && existing.tenantId !== user.id && !agentCanWrite) {
      if (user.role !== 'estate_manager' || !(await userManagesListing(user.id, existing.listingId))) {
        return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
      }
    }

    const body: Record<string, unknown> = await request.json();
    const requestInfoAction = body.action === 'request_info' || body.requestedInfoAt !== undefined;
    let requestedInfo: { items: string[]; message?: string; dueAt?: string } | null = null;
    if (requestInfoAction) {
      const parsedRequestInfo = requestInfoSchema.safeParse(body.requestInfo ?? {
        items: ['additional_information'],
        message: typeof body.landlordNotes === 'string' ? body.landlordNotes : undefined,
      });
      if (!parsedRequestInfo.success) {
        return NextResponse.json({ error: 'Provide at least one information request.' }, { status: 400 });
      }
      requestedInfo = parsedRequestInfo.data;
    }

    const allowedFields = ['status', 'landlordNotes', 'message', 'rejectionReason'];
    const patch: Record<string, unknown> = {};
    for (const key of allowedFields) {
      if (body[key] !== undefined) patch[key] = body[key];
    }
    if (body.stage) patch.stage = body.stage;
    if (body.screeningStatus) patch.screeningStatus = body.screeningStatus;
    if (body.guarantorData) patch.guarantorData = body.guarantorData;
    if (requestInfoAction && requestedInfo) {
      patch.status = 'under_review';
      patch.requestedInfoAt = new Date();
      patch.requestedInfo = requestedInfo;
      patch.requestedInfoDueAt = requestedInfo.dueAt ? new Date(requestedInfo.dueAt) : null;
      if (requestedInfo.message && !patch.landlordNotes) patch.landlordNotes = requestedInfo.message;
    }

    if (user.role === 'tenant' && existing.tenantId === user.id) {
      if (body.status !== 'withdrawn' || Object.keys(body).some((key) => key !== 'status')) {
        return NextResponse.json({ error: 'Tenants may only withdraw their own pending application.' }, { status: 403 });
      }
      const withdrawn = await prisma.application.updateMany({
        where: { id, tenantId: user.id, status: { in: ['pending', 'under_review'] } },
        data: { status: 'withdrawn' },
      });
      if (withdrawn.count === 0) {
        return NextResponse.json({ error: 'This application can no longer be withdrawn.' }, { status: 409 });
      }
      const updated = await prisma.application.findUnique({
        where: { id },
        include: {
          listing: { select: { id: true, title: true, description: true, address: true, area: true, state: true, price: true, pricePeriod: true, listingType: true, status: true, amenities: true, propertyType: true, images: { where: { isCover: true }, take: 5, select: { url: true } } } },
          tenant: { select: { id: true, fullName: true, email: true, phone: true, avatarUrl: true, employmentStatus: true, employerName: true, jobTitle: true, yearlyIncome: true, profileBio: true, idVerified: true, ninVerified: true, createdAt: true } },
          landlord: { select: { id: true, fullName: true, email: true } },
        },
      });
      return NextResponse.json({ success: true, data: serialize(updated) });
    }

    if (user.role === 'agent') {
      if (!agentCanWrite) {
        return NextResponse.json({ error: 'Your assignment allows application viewing but not application changes' }, { status: 403 });
      }
      if (body.status !== undefined || body.action === 'approve' || body.action === 'reject') {
        return NextResponse.json({ error: 'Agents can recommend an application decision; the landlord must make the final decision' }, { status: 403 });
      }
      if (body.action === 'recommend') {
        patch.stage = body.recommendation === 'approve' ? 'recommended_approval' : 'recommended_rejection';
        patch.landlordNotes = body.note || body.landlordNotes || undefined;
      }
    }

    if (patch.status && !['pending', 'under_review', 'accepted', 'rejected', 'withdrawn'].includes(patch.status as string)) {
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
    }

    const canApprove =
      user.role === 'admin' ||
      existing.landlordId === user.id ||
      (user.role === 'estate_manager' && (await userManagesListing(user.id, existing.listingId)));
    if (body.action === 'approve' && !canApprove) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    if (body.action === 'approve' && canApprove) {
      if (user.role !== 'admin') {
        const screeningGate = await assertScreeningReadyForApproval(existing.tenantId);
        if (screeningGate) return screeningGate;
      }
      const listing = await prisma.listing.findUnique({ where: { id: existing.listingId }, include: { units: { select: { id: true } }, orgListings: { select: { orgId: true } } } });
      if (!listing) return NextResponse.json({ error: 'Listing not found' }, { status: 404 });
      if (user.role === 'estate_manager') {
        const canManage = await prisma.organisation.count({ where: {
          id: { in: listing.orgListings.map((link) => link.orgId) },
          OR: [{ ownerId: user.id }, { members: { some: { userId: user.id, status: 'active', role: 'manager' } } }],
        } });
        if (!canManage) return NextResponse.json({ error: 'Only the organisation owner or manager can approve a tenancy.' }, { status: 403 });
      }
      if (!listing.unitId && listing.units.length > 1) return NextResponse.json({ error: 'Link this application to an individual unit listing before approving a tenancy.' }, { status: 409 });
      const unitId = listing.unitId || listing.units[0]?.id;
      return await prisma.$transaction(async (tx) => {
        // Match inventory's lock order. Concurrent approvals for different
        // listings of the same unit must not create competing tenancies.
        if (unitId) await tx.$queryRaw`SELECT id FROM units WHERE id = ${unitId} FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM listings WHERE id = ${listing.id} FOR UPDATE`;
        const current = await tx.application.findUnique({ where: { id }, select: { status: true } });
        if (!current || !['pending', 'under_review'].includes(current.status)) return NextResponse.json({ error: 'This application has already been decided. Refresh to view its current status.' }, { status: 409 });
        if (unitId && listing.listingType !== 'sale') {
          const unit = await tx.unit.findUnique({ where: { id: unitId }, select: { status: true, occupancy: true, occupancyState: true, currentTenantId: true } });
          if (!unit || unit.currentTenantId || unit.status !== 'AVAILABLE' || unit.occupancy !== 'VACANT' || !['vacant', 'available'].includes(unit.occupancyState)) return NextResponse.json({ error: 'This unit is not available for a new tenancy.' }, { status: 409 });
        }
        const duplicate = await tx.agreement.findFirst({ where: {
          ...(unitId ? { listing: unitListingScope(unitId, listing.id) } : { listingId: listing.id }),
          type: listing.listingType === 'sale' ? 'sale' : { not: 'sale' },
          OR: [
            { status: { in: ['draft', 'pending_landlord', 'pending_tenant', 'tenant_signed', 'landlord_signed'] } },
            { status: 'fully_signed', OR: [{ endDate: null }, { endDate: { gte: new Date() } }] },
          ],
        }, select: { id: true } });
        if (duplicate) return NextResponse.json({ error: 'An active or pending agreement already exists for this unit. Review it before creating another tenancy.' }, { status: 409 });
        const start = new Date(); start.setMonth(start.getMonth() + 1);
        const agreement = await tx.agreement.create({ data: {
          listingId: existing.listingId, landlordId: existing.landlordId, tenantId: existing.tenantId,
          type: listing.listingType === 'sale' ? 'sale' : 'rental', status: 'draft',
          startDate: start, endDate: new Date(start.getTime() + 365 * 24 * 60 * 60 * 1000),
          rentAmount: listing.price, rentPeriod: listing.pricePeriod === 'year' ? 'annually' : listing.pricePeriod === 'night' ? 'nightly' : 'monthly',
          cautionDeposit: listing.cautionDeposit, serviceCharge: listing.serviceCharge,
        } });
        const updated = await tx.application.update({ where: { id }, data: { ...patch, status: 'accepted', stage: 'approved', reviewedAt: new Date() }, include: {
          listing: { select: { id: true, title: true, address: true, area: true, state: true, price: true, pricePeriod: true, images: { where: { isCover: true }, take: 1, select: { url: true } } } },
          tenant: { select: { id: true, fullName: true, email: true, phone: true, avatarUrl: true, employmentStatus: true, employerName: true, jobTitle: true, yearlyIncome: true, profileBio: true, idVerified: true, ninVerified: true, createdAt: true } },
          landlord: { select: { id: true, fullName: true, email: true } },
        } });
        return NextResponse.json({ success: true, data: { ...serialize(updated), agreement } });
      });
    }

    const updateOptions: any = {};
    updateOptions.where = { id };
    updateOptions.data = {
      ...patch,
      reviewedAt: patch.status && ['accepted', 'rejected'].includes(patch.status as string) ? new Date() : undefined,
    };
    updateOptions.include = {
      listing: { select: { id: true, title: true, address: true, area: true, state: true, price: true, pricePeriod: true, images: { where: { isCover: true }, take: 1, select: { url: true } } } },
      tenant: { select: { id: true, fullName: true, email: true, phone: true, avatarUrl: true, employmentStatus: true, employerName: true, jobTitle: true, yearlyIncome: true, profileBio: true, idVerified: true, ninVerified: true, createdAt: true } },
      landlord: { select: { id: true, fullName: true, email: true } },
    };

    const updated = await prisma.application.update(updateOptions);
    if (requestInfoAction) {
      const notificationDelegate = (prisma as unknown as { notification?: { create: (args: unknown) => Promise<unknown> } }).notification;
      if (notificationDelegate?.create) {
        await notificationDelegate.create({
          data: {
            userId: existing.tenantId,
            type: 'screening',
            title: 'More information needed',
            body: `${user.fullName} requested more information for your application to ${existing.listing?.title ?? 'the property'}.`,
            data: {
              actionUrl: `/dashboard/tenant/applications/${id}`,
              applicationId: id,
              listingId: existing.listingId,
              messageKey: 'rentalApplicationInfoRequested',
            },
          },
        }).catch((error) => console.error('Application information request notification error:', error));
      }
    }
    return NextResponse.json({ success: true, data: serialize(updated as any) });
  } catch (error) {
    const limitResponse = quotaError(error);
    if (limitResponse) return limitResponse;
    console.error('applications/[id] PATCH error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
