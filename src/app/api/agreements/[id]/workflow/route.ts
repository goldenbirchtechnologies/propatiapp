import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { Prisma } from '@prisma/client';
import { notificationService } from '@/lib/notification-service';
import { getActiveAgentAssignment, hasAgentPermission } from '@/lib/agent-access';
import { userManagesListing } from '@/lib/org-scope';
import {
  approvalStatusForRoute,
  createTimelineEvent,
  defaultSignatories,
  getAgreementWorkflow,
  getTemplateVars,
} from '@/lib/agreements/workflow';
import {
  findAgreementType,
  type AgreementApprovalRoute,
  type AgreementWorkflowStatus,
} from '@/lib/agreements/catalog';

const actionSchema = z.object({
  action: z.enum([
    'submit_review',
    'approve',
    'issue',
    'invite_signatures',
    'send_reminder',
    'request_correction',
    'cancel',
    'update_extraction',
  ]),
  note: z.string().max(2000).optional(),
  signatureMode: z.enum(['sequential', 'parallel']).optional(),
  extraction: z
    .object({
      fields: z.record(z.string()),
      confidence: z.record(z.number()).optional(),
      warnings: z.array(z.string()).optional(),
      mode: z.enum(['ocr', 'manual', 'fallback']).optional(),
    })
    .optional(),
});

function databaseStatusForWorkflow(status: AgreementWorkflowStatus) {
  if (status === 'executed') return 'fully_signed' as const;
  if (status === 'expired') return 'expired' as const;
  if (status === 'cancelled' || status === 'rejected' || status === 'superseded') {
    return 'terminated' as const;
  }
  if (
    status === 'issued' ||
    status === 'awaiting_signature' ||
    status === 'partially_signed'
  ) {
    return 'pending_tenant' as const;
  }
  return 'draft' as const;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await withAuth(request, ['agent', 'landlord', 'estate_manager', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  const { id } = await params;

  try {
    const body = actionSchema.parse(await request.json());
    const agreement = await prisma.agreement.findUnique({
      where: { id },
      include: {
        listing: {
          select: {
            id: true,
            ownerId: true,
            agentId: true,
            title: true,
          },
        },
        landlord: { select: { id: true, fullName: true, email: true } },
        tenant: { select: { id: true, fullName: true, email: true } },
      },
    });

    if (!agreement) {
      return NextResponse.json({ error: 'Agreement not found.' }, { status: 404 });
    }

    const vars = getTemplateVars(agreement.templateVars);
    const workflow = getAgreementWorkflow(agreement.templateVars);
    const type = findAgreementType(
      typeof vars.agreementTypeId === 'string' ? vars.agreementTypeId : agreement.type
    );
    const approvalRoute: AgreementApprovalRoute =
      workflow.approvalRoute ?? type?.approvalRoute ?? 'review';
    const isParticipant =
      agreement.agentId === user.id ||
      agreement.landlordId === user.id ||
      agreement.tenantId === user.id ||
      user.role === 'admin' ||
      (user.role === 'estate_manager' && (await userManagesListing(user.id, agreement.listingId)));

    if (!isParticipant) {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    let assignmentPermissions: unknown = null;
    if (user.role === 'agent') {
      const assignment = await getActiveAgentAssignment(user.id, agreement.listingId);
      assignmentPermissions = assignment?.permissions ?? null;
    }

    const current = workflow.status;
    let nextStatus = current;
    let timelineLabel = '';
    const now = new Date().toISOString();

    switch (body.action) {
      case 'submit_review': {
        if (!['draft', 'extraction_review', 'pending_review'].includes(current)) {
          return NextResponse.json(
            { error: 'This agreement has already moved beyond the review stage.' },
            { status: 409 }
          );
        }
        if (
          user.role === 'agent' &&
          !hasAgentPermission(
            assignmentPermissions,
            'submit_for_review',
            'generate_agreements',
            'upload_agreements'
          ) &&
          agreement.agentId !== user.id
        ) {
          return NextResponse.json(
            { error: 'Review submission is not included in your property mandate.' },
            { status: 403 }
          );
        }
        nextStatus = approvalStatusForRoute(approvalRoute);
        timelineLabel =
          approvalRoute === 'legal'
            ? 'Submitted for legal review'
            : approvalRoute === 'owner'
              ? 'Submitted for owner approval'
              : approvalRoute === 'company'
                ? 'Submitted for company approval'
                : 'Submitted for review';
        break;
      }
      case 'approve': {
        if (user.role === 'agent') {
          return NextResponse.json(
            { error: 'Agents cannot approve their own agreements.' },
            { status: 403 }
          );
        }
        if (
          approvalRoute === 'legal' &&
          user.role !== 'admin'
        ) {
          return NextResponse.json(
            { error: 'Legal review must be completed by an authorised reviewer.' },
            { status: 403 }
          );
        }
        if (
          approvalRoute === 'owner' &&
          user.role !== 'admin' &&
          agreement.listing.ownerId !== user.id
        ) {
          return NextResponse.json(
            { error: 'Only the property owner can complete owner approval.' },
            { status: 403 }
          );
        }
        nextStatus = 'approved';
        timelineLabel = 'Approval completed';
        break;
      }
      case 'issue':
      case 'invite_signatures': {
        const mayIssueWithinMandate =
          user.role === 'admin' ||
          (type?.mayIssueWithinMandate === true &&
            (agreement.listing.agentId === user.id ||
              hasAgentPermission(
                assignmentPermissions,
                'issue_agreements',
                'manage_shortlets',
                'manage_shortlet_bookings',
                'manage_documents'
              )));
        if (current !== 'approved' && !mayIssueWithinMandate) {
          return NextResponse.json(
            {
              error:
                'This agreement needs the required approval before signatures can be invited.',
            },
            { status: 409 }
          );
        }
        nextStatus = 'awaiting_signature';
        timelineLabel =
          body.action === 'issue' ? 'Agreement issued for signature' : 'Signatures invited';
        break;
      }
      case 'send_reminder': {
        if (!['issued', 'awaiting_signature', 'partially_signed'].includes(current)) {
          return NextResponse.json(
            { error: 'Reminders are only available while signatures are outstanding.' },
            { status: 409 }
          );
        }
        nextStatus = current;
        timelineLabel = 'Signature reminder sent';
        break;
      }
      case 'request_correction': {
        if (!body.note?.trim()) {
          return NextResponse.json(
            { error: 'Describe the correction required.' },
            { status: 400 }
          );
        }
        nextStatus = 'extraction_review';
        timelineLabel = 'Correction requested';
        break;
      }
      case 'cancel': {
        if (['executed', 'cancelled', 'superseded'].includes(current)) {
          return NextResponse.json(
            { error: 'This agreement can no longer be cancelled.' },
            { status: 409 }
          );
        }
        nextStatus = 'cancelled';
        timelineLabel = 'Agreement cancelled';
        break;
      }
      case 'update_extraction': {
        if (!['draft', 'extraction_review'].includes(current)) {
          return NextResponse.json(
            { error: 'Extracted information can only be edited before review starts.' },
            { status: 409 }
          );
        }
        if (!body.extraction) {
          return NextResponse.json(
            { error: 'No extracted information was supplied.' },
            { status: 400 }
          );
        }
        nextStatus = 'draft';
        timelineLabel = 'Extracted information corrected';
        break;
      }
    }

    const signatoryResult =
      body.action === 'issue' || body.action === 'invite_signatures'
        ? defaultSignatories({
            owner: agreement.landlord,
            client: agreement.tenant,
            roles: type?.signatureRoles ?? ['Landlord / property owner', 'Tenant / renter'],
          })
        : workflow.signatories;

    if (body.action === 'issue' || body.action === 'invite_signatures') {
      signatoryResult.forEach((signer, index) => {
        signer.status =
          (body.signatureMode ?? workflow.signatureMode) === 'sequential' && index > 0
            ? 'not_invited'
            : 'invited';
        signer.invitedAt = signer.status === 'invited' ? now : undefined;
      });
    }

    const nextWorkflow = {
      ...workflow,
      status: nextStatus,
      approvalRoute,
      signatureMode: body.signatureMode ?? workflow.signatureMode,
      signatories: signatoryResult,
      timeline: [
        ...workflow.timeline,
        createTimelineEvent({
          action: body.action,
          label: timelineLabel,
          note: body.note,
          actorId: user.id,
          actorName: user.fullName,
        }),
      ],
      extraction: body.extraction
        ? {
            mode: body.extraction.mode ?? 'manual',
            fields: body.extraction.fields,
            confidence: body.extraction.confidence ?? {},
            warnings: body.extraction.warnings ?? [],
          }
        : workflow.extraction,
      versions:
        body.action === 'update_extraction'
          ? [
              ...workflow.versions,
              {
                version: workflow.versions.length + 1,
                label: `Extraction correction ${workflow.versions.length + 1}`,
                createdAt: now,
                createdBy: user.fullName || user.email,
              },
            ]
          : workflow.versions,
    };

    const updated = await prisma.agreement.update({
      where: { id },
      data: {
        status: databaseStatusForWorkflow(nextStatus),
        templateVars: {
          ...vars,
          workflow: nextWorkflow,
        } as unknown as Prisma.InputJsonValue,
      },
      select: {
        id: true,
        status: true,
        updatedAt: true,
        templateVars: true,
      },
    });

    if (body.action === 'submit_review') {
      const reviewers = await prisma.user.findMany({
        where: { role: 'admin' },
        select: { id: true },
        take: 10,
      });
      notificationService
        .notifyUsersForEvent({
          userIds: reviewers.map((reviewer) => reviewer.id),
          type: 'agreement',
          title: 'Agreement review required',
          message: `${agreement.listing.title} is waiting for ${timelineLabel.toLowerCase()}.`,
          actionUrl: '/dashboard/admin/agreements',
          metadata: { agreementId: agreement.id },
          channels: ['inapp'],
        })
        .catch(() => undefined);
    }

    if (body.action === 'issue' || body.action === 'invite_signatures') {
      await Promise.all(
        [agreement.landlordId, agreement.tenantId].map((signerId) =>
          notificationService
            .notifyUsersForEvent({
              userIds: [signerId],
              type: 'agreement',
              title: 'Agreement ready for signature',
              message: `${agreement.listing.title} has been issued for your signature.`,
              actionUrl:
                signerId === agreement.landlordId
                  ? `/dashboard/landlord/agreements/${agreement.id}`
                  : `/dashboard/tenant/agreements/${agreement.id}`,
              metadata: { agreementId: agreement.id },
              channels: ['inapp'],
            })
            .catch(() => undefined)
        )
      );
    }

    if (body.action === 'send_reminder') {
      const outstanding = signatoryResult
        .filter((signatory) => signatory.status !== 'signed')
        .map((signatory) => signatory.id)
        .filter((signerId): signerId is string => Boolean(signerId));
      await Promise.all(
        outstanding.map((signerId) =>
          notificationService
            .notifyUsersForEvent({
              userIds: [signerId],
              type: 'agreement',
              title: 'Signature reminder',
              message: `${agreement.listing.title} is still waiting for your signature.`,
              actionUrl:
                signerId === agreement.landlordId
                  ? `/dashboard/landlord/agreements/${agreement.id}`
                  : `/dashboard/tenant/agreements/${agreement.id}`,
              metadata: { agreementId: agreement.id },
              channels: ['inapp'],
            })
            .catch(() => undefined)
        )
      );
    }

    return NextResponse.json({
      success: true,
      data: updated,
      workflow: nextWorkflow,
    });
  } catch (error) {
    console.error('Agreement workflow action error:', error);
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json(
        { error: 'Invalid workflow action.' },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: 'The workflow action could not be completed.' },
      { status: 500 }
    );
  }
}
