import { ownedUpload, resolveSigners } from '@/lib/agreements/signing-service';
import { SigningError } from '@/lib/agreements/signing';
import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { paginationSchema, createAgreementSchema } from '@/lib/validators';
import { prisma } from '@/lib/prisma';
import { AgreementStatus, Prisma } from '@prisma/client';
import { notificationService } from '@/lib/notification-service';
import { sendBrandedEmailToUser } from '@/lib/email/event-delivery';
import { renderAgreementCreatedEmail } from '@/lib/email/templates/agreement-created';
import { z } from 'zod';
import { hasAgentAccessToListing } from '@/lib/agent-access';
import { userManagesListing } from '@/lib/org-scope';
import {
  AGREEMENT_STATUS_LABELS,
  findAgreementType,
  type AgreementApprovalRoute,
} from '@/lib/agreements/catalog';
import {
  approvalStatusForRoute,
  createTimelineEvent,
  defaultSignatories,
} from '@/lib/agreements/workflow';

export async function GET(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const searchParams = request.nextUrl.searchParams;
    const params = Object.fromEntries(searchParams.entries());
    const { page, limit, sort, ...filters } = paginationSchema
      .extend({
        status: z.enum(Object.values(AgreementStatus) as [string, ...string[]]).optional(),
        type: z.enum(['rental', 'sale', 'short_let', 'share']).optional(),
        listingId: z.string().min(1).optional(),
      })
      .parse(params);

    const skip = (page - 1) * limit;
    const take = limit;

    // Build where clause based on user role
    const where: Record<string, unknown> = {};

    if (user.role === 'landlord') {
      where.landlordId = user.id;
    } else if (user.role === 'tenant') {
      where.tenantId = user.id;
    } else if (user.role === 'agent') {
      where.agentId = user.id;
    } else if (user.role !== 'admin') {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    if (filters.status) where.status = filters.status;
    if (filters.type) where.type = filters.type;
    if (filters.listingId) where.listingId = filters.listingId;

    let orderBy: Record<string, string> = { createdAt: 'desc' };
    if (sort) {
      const sortField = sort.replace(/^[-+]/, '');
      const sortOrder = sort.startsWith('-') ? 'desc' : 'asc';
      orderBy = { [sortField]: sortOrder };
    }

    const [agreements, total] = await Promise.all([
      prisma.agreement.findMany({
        where,
        orderBy,
        skip,
        take,
        include: {
          listing: { select: { id: true, title: true, area: true, state: true } },
          landlord: { select: { id: true, fullName: true, email: true, phone: true } },
          tenant: { select: { id: true, fullName: true, email: true, phone: true } },
          agent: { select: { id: true, fullName: true, email: true, agentTier: true } },
          signatures: { select: { id: true, role: true, signedAt: true } },
        },
      }),
      prisma.agreement.count({ where }),
    ]);

    return NextResponse.json({
      success: true,
      data: agreements,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    console.error('Agreements GET error:', error);
    if (error instanceof Error && error.name === 'ZodError') {
      console.error('Zod validation details:', (error as { details?: unknown }).details);
      return NextResponse.json({ error: 'Invalid query parameters' }, { status: 400 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request, ['landlord', 'agent', 'estate_manager', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    // Back-compat: older clients may send paymentSchedule
    const body = await request.json();
    const raw = body as Record<string, unknown>;
    if (!raw.rentPeriod && raw.paymentSchedule) {
      raw.rentPeriod = raw.paymentSchedule;
    }
    const validated = createAgreementSchema.parse(raw);

    // Verify listing exists and user has permission
    const listing = await prisma.listing.findUnique({
      where: { id: validated.listingId },
      select: {
        id: true,
        ownerId: true,
        agentId: true,
        status: true,
        listingType: true,
        owner: { select: { id: true, fullName: true, email: true } },
        unit: {
          select: {
            id: true,
            status: true,
            occupancy: true,
            occupancyState: true,
            building: { select: { operationalStatus: true, isArchived: true } },
            maintenanceTickets: {
              where: { status: { in: ['open', 'assigned', 'in_progress'] } },
              select: { id: true },
              take: 1,
            },
          },
        },
      },
    });

    if (!listing) {
      return NextResponse.json({ error: 'Listing not found' }, { status: 404 });
    }

    // Landlord must own the listing, agent must be assigned, admin can do anything
    if (user.role === 'landlord' && listing.ownerId !== user.id) {
      return NextResponse.json({ error: 'FORBIDDEN: Not the listing owner' }, { status: 403 });
    }

    if (user.role === 'agent') {
      const isDirectAgent = listing.agentId === user.id;
      const requestedPermission =
        validated.creationMethod === 'upload' ? 'upload_agreements' : 'generate_agreements';
      const hasDelegatedAccess = await hasAgentAccessToListing(
        user.id,
        listing.id,
        requestedPermission,
        'generate_agreements',
        'upload_agreements'
      );
      if (!isDirectAgent && !hasDelegatedAccess) {
        return NextResponse.json(
          {
            error:
              validated.creationMethod === 'upload'
                ? 'FORBIDDEN: Agreement uploading is not delegated for this property'
                : 'FORBIDDEN: Agreement generation is not delegated for this property',
          },
          { status: 403 }
        );
      }
    }

    if (user.role === 'estate_manager') {
      if (!(await userManagesListing(user.id, listing.id))) {
        return NextResponse.json(
          { error: 'FORBIDDEN: This property is outside your managed portfolio' },
          { status: 403 }
        );
      }

      if (
        listing.unit?.building?.isArchived ||
        listing.unit?.building?.operationalStatus !== 'operational'
      ) {
        return NextResponse.json(
          { error: 'This building is not operational and cannot receive a new agreement.' },
          { status: 409 }
        );
      }

      if (
        listing.unit?.status === 'MAINTENANCE' ||
        ['under_maintenance', 'out_of_service'].includes(listing.unit?.occupancyState ?? '') ||
        listing.unit?.maintenanceTickets.length
      ) {
        return NextResponse.json(
          {
            error:
              'This unit has a maintenance restriction. Resolve it before creating an agreement.',
          },
          { status: 409 }
        );
      }

      if (validated.type === 'short_let' && listing.listingType !== 'short_let') {
        return NextResponse.json(
          { error: 'Shortlet agreements must use a shortlet listing.' },
          { status: 400 }
        );
      }

      const startDate = new Date(validated.startDate);
      const endDate = new Date(validated.endDate);
      const conflictingAgreement = await prisma.agreement.findFirst({
        where: {
          listingId: listing.id,
          status: {
            in: [
              'draft',
              'pending_landlord',
              'pending_tenant',
              'tenant_signed',
              'landlord_signed',
              'fully_signed',
            ],
          },
          AND: [
            { OR: [{ startDate: null }, { startDate: { lt: endDate } }] },
            { OR: [{ endDate: null }, { endDate: { gt: startDate } }] },
          ],
        },
        select: { id: true },
      });
      if (conflictingAgreement) {
        return NextResponse.json(
          {
            error:
              'An active or pending agreement overlaps the selected dates. Review the existing agreement before creating another one.',
          },
          { status: 409 }
        );
      }

      const details = validated.templateVars?.details;
      const bookingId =
        validated.templateVars?.bookingId ||
        (details && typeof details === 'object' && !Array.isArray(details)
          ? (details as { bookingId?: unknown }).bookingId
          : undefined);
      if (validated.type === 'short_let' && typeof bookingId !== 'string') {
        return NextResponse.json(
          { error: 'Select a shortlet booking before creating this agreement.' },
          { status: 400 }
        );
      }
      if (typeof bookingId === 'string') {
        const booking = await prisma.booking.findFirst({
          where: { id: bookingId, listingId: listing.id, status: { in: ['pending', 'confirmed'] } },
          select: { id: true, guestId: true, checkIn: true, checkOut: true },
        });
        if (!booking || booking.guestId !== validated.tenantId) {
          return NextResponse.json(
            { error: 'The selected booking is not linked to this property and guest.' },
            { status: 400 }
          );
        }
        if (
          booking.checkIn >= validated.endDate.slice(0, 10) ||
          booking.checkOut <= validated.startDate.slice(0, 10)
        ) {
          return NextResponse.json(
            { error: 'The agreement dates do not cover the selected booking.' },
            { status: 409 }
          );
        }
      }
    }

    // Resolve an exact account email only after verifying ownership of the listing.
    const tenant = await prisma.user.findUnique({
      where:
        user.role === 'landlord' && validated.tenantId.includes('@')
          ? { email: validated.tenantId.trim().toLowerCase() }
          : { id: validated.tenantId },
      select: { id: true, role: true, fullName: true, email: true },
    });

    if (!tenant || tenant.role !== 'tenant') {
      return NextResponse.json({ error: 'Invalid tenant' }, { status: 400 });
    }

    // Validate agent if provided
    if (validated.agentId) {
      const agent = await prisma.user.findUnique({
        where: { id: validated.agentId },
        select: { id: true, role: true, agentApproved: true },
      });
      if (!agent || agent.role !== 'agent') {
        return NextResponse.json({ error: 'Invalid agent' }, { status: 400 });
      }
    }

    const agreementType = findAgreementType(validated.agreementTypeId ?? validated.type);
    const approvalRoute: AgreementApprovalRoute = agreementType?.approvalRoute ?? 'review';
    const workflowStatus = validated.submitForReview
      ? approvalStatusForRoute(approvalRoute)
      : validated.creationMethod === 'upload'
        ? 'extraction_review'
        : 'draft';
    const now = new Date().toISOString();
    const primarySignatories = defaultSignatories({
      owner: {
        id: listing.ownerId,
        fullName: listing.owner.fullName,
        email: listing.owner.email,
      },
      client: {
        id: tenant.id,
        fullName: tenant.fullName,
        email: tenant.email,
      },
      roles:
        agreementType?.signatureRoles.slice(0, 2) ??
        (validated.type === 'sale'
          ? ['Seller', 'Buyer']
          : validated.type === 'short_let'
            ? ['Host', 'Guest']
            : ['Landlord', 'Tenant']),
    });
    const additionalSignatories = (validated.additionalSignatories ?? []).map(
      (signatory, index) => ({
        id: undefined,
        name: signatory.name,
        email: signatory.email || undefined,
        role: signatory.role,
        order: primarySignatories.length + index + 1,
        status: 'not_invited' as const,
      })
    );
    const sourceDocument =
      validated.creationMethod === 'upload'
        ? await ownedUpload(validated.sourceDocumentId, user.id)
        : null;
    const signatories = await resolveSigners(
      [...primarySignatories, ...additionalSignatories],
      validated.submitForReview ? agreementType?.signatureRoles : []
    );
    const workflow = {
      status: workflowStatus,
      approvalRoute,
      signatureMode: validated.signatureMode ?? 'parallel',
      signatories,
      timeline: [
        createTimelineEvent({
          action: validated.creationMethod === 'upload' ? 'uploaded' : 'created',
          label:
            validated.creationMethod === 'upload'
              ? 'Existing agreement uploaded'
              : 'Agreement created from platform template',
          note: validated.submitForReview ? 'Submitted for review on creation.' : undefined,
          actorId: user.id,
          actorName: user.fullName,
        }),
      ],
      extraction: validated.extraction
        ? {
            mode: validated.extraction.mode ?? 'manual',
            fields: validated.extraction.fields,
            confidence: validated.extraction.confidence ?? {},
            warnings: validated.extraction.warnings ?? [],
          }
        : undefined,
      versions: [
        {
          version: 1,
          label: 'Initial agreement',
          createdAt: now,
          createdBy: user.fullName || user.email,
        },
      ],
    };

    const templateVars = {
      ...(validated.templateVars ?? {}),
      agreementTitle: validated.agreementTitle ?? null,
      agreementTypeId: validated.agreementTypeId ?? validated.type,
      category: validated.category ?? agreementType?.category ?? null,
      classification: validated.classification ?? agreementType?.classification ?? 'contractual',
      creationMethod: validated.creationMethod ?? 'template',
      transactionType:
        validated.transactionType ?? agreementType?.transactionType ?? validated.type,
      dealId: validated.dealId ?? null,
      sourceDocument,
      sourceUploaderId: sourceDocument ? user.id : null,
      signaturePositions: [],
      pdfUrl: null,
      workflow,
    };

    const agreement = await prisma.agreement.create({
      data: {
        listingId: validated.listingId,
        tenantId: tenant.id,
        type: validated.type,
        startDate: validated.startDate,
        endDate: validated.endDate,
        rentAmount: validated.rentAmount,
        rentPeriod: validated.rentPeriod,
        cautionDeposit: validated.cautionDeposit,
        serviceCharge: validated.serviceCharge,
        noticePeriodDays: validated.noticePeriodDays,
        specialClauses: validated.specialClauses,
        riskTier: validated.riskTier,
        jurisdictionState: validated.jurisdictionState,
        governingStatute: validated.governingStatute,
        headTenantVerified: validated.headTenantVerified,

        templateVars: templateVars as unknown as Prisma.InputJsonValue,
        status: 'draft',
        landlordId: user.role === 'landlord' ? user.id : listing.ownerId,
        agentId: validated.agentId ?? (user.role === 'agent' ? user.id : listing.agentId) ?? null,
      },
      include: {
        listing: { select: { id: true, title: true, area: true, state: true } },
        landlord: { select: { id: true, fullName: true, email: true } },
        tenant: { select: { id: true, fullName: true, email: true } },
        agent: { select: { id: true, fullName: true, email: true } },
      },
    });

    const formatDate = (value: Date | null) =>
      value ? value.toISOString().slice(0, 10) : 'Not specified';
    await Promise.allSettled([
      sendBrandedEmailToUser({
        userId: agreement.tenant.id,
        type: 'agreement',
        email: renderAgreementCreatedEmail({
          recipientName: agreement.tenant.fullName,
          recipientRole: 'tenant',
          otherPartyName: agreement.landlord.fullName,
          propertyTitle: agreement.listing.title,
          agreementId: agreement.id,
          startDate: formatDate(agreement.startDate),
          endDate: formatDate(agreement.endDate),
          rentAmount: agreement.rentAmount?.toString() || '0',
        }),
      }),
      ...(agreement.landlord.id === user.id
        ? []
        : [
            sendBrandedEmailToUser({
              userId: agreement.landlord.id,
              type: 'agreement',
              email: renderAgreementCreatedEmail({
                recipientName: agreement.landlord.fullName,
                recipientRole: 'landlord',
                otherPartyName: agreement.tenant.fullName,
                propertyTitle: agreement.listing.title,
                agreementId: agreement.id,
                startDate: formatDate(agreement.startDate),
                endDate: formatDate(agreement.endDate),
                rentAmount: agreement.rentAmount?.toString() || '0',
              }),
            }),
          ]),
    ]);

    const actionUrl = '/dashboard/tenant/agreements/' + agreement.id;
    notificationService
      .notifyUsersForEvent({
        userIds: [tenant.id],
        type: 'agreement',
        event: { name: 'draft', property: agreement.listing.title, kind: validated.type },
        actionUrl,
        metadata: { agreementId: agreement.id, actionUrl },
        channels: ['inapp'],
      })
      .catch(() => undefined);

    if (validated.submitForReview) {
      const reviewers = await prisma.user.findMany({
        where: { role: 'admin' },
        select: { id: true },
        take: 10,
      });
      notificationService
        .notifyUsersForEvent({
          userIds: reviewers.map((reviewer) => reviewer.id),
          type: 'agreement',
          event: { name: 'review', property: agreement.listing.title, stage: workflowStatus },
          actionUrl: `/dashboard/admin/agreements/${agreement.id}/sign`,
          metadata: {
            agreementId: agreement.id,
            actionUrl: '/dashboard/admin/agreements/' + agreement.id + '/sign',
          },
          channels: ['inapp'],
        })
        .catch(() => undefined);
    }

    return NextResponse.json({ success: true, data: agreement }, { status: 201 });
  } catch (error) {
    if (error instanceof SigningError)
      return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('Agreements POST error:', error);
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ error: 'Invalid request body', details: error }, { status: 400 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
