import { ownedUpload, resolveSigners } from '@/lib/agreements/signing-service';
import { SigningError } from '@/lib/agreements/signing';
import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { Prisma } from '@prisma/client';
import {
  createTimelineEvent,
  getAgreementWorkflow,
  getTemplateVars,
} from '@/lib/agreements/workflow';
import { hasAgentAccessToListing } from '@/lib/agent-access';
import { userManagesListing } from '@/lib/org-scope';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  const { id } = await params;

  try {
    const agreement = await prisma.agreement.findUnique({
      where: { id },
      include: {
        listing: true,
        landlord: {
          select: { id: true, fullName: true, email: true, phone: true, avatarUrl: true },
        },
        tenant: { select: { id: true, fullName: true, email: true, phone: true, avatarUrl: true } },
        agent: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            avatarUrl: true,
            agentTier: true,
          },
        },
        signatures: {
          select: {
            id: true,
            role: true,
            ipAddress: true,
            userAgent: true,
            signedAt: true,
            consentText: true,
            consentVersion: true,
            documentHash: true,
            bindingHash: true,
            verificationMethod: true,
            verificationChannel: true,
            verificationDestination: true,
            verifiedAt: true,
          },
        },
        auditEvents: {
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          select: { id: true, action: true, payload: true, ipAddress: true, userAgent: true, previousHash: true, eventHash: true, createdAt: true, actorId: true },
        },
        evidenceCertificate: {
          select: { certificateNumber: true, certificateHash: true, pdfContentHash: true, responsibleOfficer: true, generatedAt: true },
        },
        transactions: {
          select: { id: true, type: true, amount: true, status: true, createdAt: true },
        },
        rentSchedule: true,
        stampDuty: {
          select: {
            status: true,
            amount: true,
            remitaRrr: true,
            certificateNumber: true,
            certificateUrl: true,
            paidAt: true,
            issuedAt: true,
          },
        },
      },
    });

    if (!agreement) {
      return NextResponse.json({ error: 'Agreement not found' }, { status: 404 });
    }

    // Check permissions
    const agentCanView =
      user.role === 'agent' &&
      (await hasAgentAccessToListing(
        user.id,
        agreement.listingId,
        'manage_tenancy',
        'view_agreements'
      ));
    const isParticipant =
      agreement.landlordId === user.id ||
      agreement.tenantId === user.id ||
      agreement.agentId === user.id ||
      agentCanView ||
      user.role === 'admin' ||
      (user.role === 'estate_manager' && (await userManagesListing(user.id, agreement.listingId)));

    if (!isParticipant) {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    return NextResponse.json({
      success: true,
      data: {
        ...agreement,
        transactions: agreement.transactions.map((t) => ({ ...t, amount: String(t.amount) })),
      },
    });
  } catch (error) {
    console.error('Agreement GET error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authResult = await withAuth(request, ['landlord', 'agent', 'estate_manager', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  const { id } = await params;

  try {
    const body = await request.json();

    const agreement = await prisma.agreement.findUnique({
      where: { id },
      select: {
        id: true,
        landlordId: true,
        agentId: true,
        status: true,
        templateVars: true,
        updatedAt: true,
        lockStatus: true,
        listingId: true,
        listing: { select: { ownerId: true } },
      },
    });

    if (!agreement) {
      return NextResponse.json({ error: 'Agreement not found' }, { status: 404 });
    }

    // Check permissions
    const agentCanUpdate =
      user.role === 'agent' &&
      (await hasAgentAccessToListing(
        user.id,
        agreement.listingId,
        'manage_tenancy',
        'negotiate_terms'
      ));
    const estateManagerCanUpdate =
      user.role === 'estate_manager' && (await userManagesListing(user.id, agreement.listingId));
    const canUpdate =
      user.role === 'admin' ||
      (user.role === 'landlord' && agreement.landlordId === user.id) ||
      (user.role === 'agent' && agreement.agentId === user.id) ||
      agentCanUpdate ||
      estateManagerCanUpdate;

    if (!canUpdate) {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    // Only allow updates in draft status
    if (agreement.status !== 'draft' || agreement.lockStatus !== 'mutable') {
      return NextResponse.json(
        { error: 'Can only update agreements in draft status' },
        { status: 400 }
      );
    }

    const bodyRecord = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    const vars = getTemplateVars(agreement.templateVars);
    const workflow = getAgreementWorkflow(agreement.templateVars);
    if (!['draft', 'extraction_review'].includes(workflow.status))
      throw new SigningError(
        'Request corrections before editing an approved or submitted document.',
        409
      );
    if (
      bodyRecord.creationMethod === 'upload' &&
      !bodyRecord.sourceDocumentId &&
      !vars.sourceDocument
    )
      throw new SigningError('Choose the original agreement to upload.');
    const source =
      bodyRecord.creationMethod === 'upload' &&
      typeof bodyRecord.sourceDocumentId === 'string' &&
      bodyRecord.sourceDocumentId !== (vars.sourceDocument as { id?: string } | null)?.id
        ? await ownedUpload(bodyRecord.sourceDocumentId, user.id)
        : vars.sourceDocument;
    const additionalSignatories = Array.isArray(bodyRecord.additionalSignatories)
      ? bodyRecord.additionalSignatories
          .filter(
            (signatory): signatory is Record<string, unknown> =>
              Boolean(signatory) && typeof signatory === 'object'
          )
          .map((signatory, index) => ({
            name: String(signatory.name ?? ''),
            email: String(signatory.email ?? '') || undefined,
            role: String(signatory.role ?? 'Additional signatory'),
            order: workflow.signatories.slice(0, 2).length + index + 1,
            status: 'not_invited' as const,
          }))
      : workflow.signatories.slice(2);
    const nextWorkflow = {
      ...workflow,
      signatureMode:
        bodyRecord.signatureMode === 'sequential' || bodyRecord.signatureMode === 'parallel'
          ? bodyRecord.signatureMode
          : workflow.signatureMode,
      signatories: await resolveSigners([
        ...workflow.signatories.slice(0, 2),
        ...additionalSignatories,
      ]),
      timeline: [
        ...workflow.timeline,
        createTimelineEvent({
          action: 'edited',
          label: 'Draft details updated',
          actorId: user.id,
          actorName: user.fullName,
        }),
      ],
      extraction:
        bodyRecord.extraction && typeof bodyRecord.extraction === 'object'
          ? {
              mode:
                (bodyRecord.extraction as Record<string, unknown>).mode === 'text' ||
                (bodyRecord.extraction as Record<string, unknown>).mode === 'ocr' ||
                (bodyRecord.extraction as Record<string, unknown>).mode === 'fallback'
                  ? ((bodyRecord.extraction as Record<string, unknown>).mode as 'ocr' | 'text' | 'fallback')
                  : 'manual',
              fields: (bodyRecord.extraction as { fields?: Record<string, string> }).fields ?? {},
              confidence:
                (bodyRecord.extraction as { confidence?: Record<string, number> }).confidence ?? {},
              warnings: (bodyRecord.extraction as { warnings?: string[] }).warnings ?? [],
            }
          : workflow.extraction,
    };
    const templateVars = {
      ...vars,
      ...(bodyRecord.agreementTitle ? { agreementTitle: bodyRecord.agreementTitle } : {}),
      ...(bodyRecord.agreementTypeId ? { agreementTypeId: bodyRecord.agreementTypeId } : {}),
      ...(bodyRecord.category ? { category: bodyRecord.category } : {}),
      ...(bodyRecord.classification ? { classification: bodyRecord.classification } : {}),
      ...(bodyRecord.transactionType ? { transactionType: bodyRecord.transactionType } : {}),
      ...(bodyRecord.dealId ? { dealId: bodyRecord.dealId } : {}),
      ...(bodyRecord.templateVars &&
      typeof bodyRecord.templateVars === 'object' &&
      'details' in bodyRecord.templateVars
        ? { details: bodyRecord.templateVars.details }
        : {}),
      ...(bodyRecord.details && typeof bodyRecord.details === 'object'
        ? { details: bodyRecord.details }
        : {}),
      sourceDocument: bodyRecord.creationMethod === 'template' ? null : source,
      creationMethod: ['upload', 'template'].includes(String(bodyRecord.creationMethod))
        ? bodyRecord.creationMethod
        : vars.creationMethod,
      ...(source !== vars.sourceDocument ? { sourceUploaderId: user.id } : {}),
      signaturePositions: [],
      workflow: nextWorkflow,
    };

    const [updatedAgreement] = await prisma.$transaction([
      prisma.agreement.update({
        where: { id, updatedAt: agreement.updatedAt, status: 'draft' },
        data: {
          ...(bodyRecord.startDate ? { startDate: String(bodyRecord.startDate) } : {}),
          ...(bodyRecord.endDate ? { endDate: String(bodyRecord.endDate) } : {}),
          ...(typeof bodyRecord.rentAmount === 'number'
            ? { rentAmount: bodyRecord.rentAmount }
            : {}),
          ...(typeof bodyRecord.rentPeriod === 'string'
            ? { rentPeriod: bodyRecord.rentPeriod }
            : {}),
          ...(typeof bodyRecord.cautionDeposit === 'number'
            ? { cautionDeposit: bodyRecord.cautionDeposit }
            : {}),
          ...(typeof bodyRecord.serviceCharge === 'number'
            ? { serviceCharge: bodyRecord.serviceCharge }
            : {}),
          ...(typeof bodyRecord.noticePeriodDays === 'number'
            ? { noticePeriodDays: bodyRecord.noticePeriodDays }
            : {}),
          ...(typeof bodyRecord.specialClauses === 'string'
            ? { specialClauses: bodyRecord.specialClauses }
            : {}),
          templateVars: templateVars as unknown as Prisma.InputJsonValue,
        },
        include: {
          listing: { select: { id: true, title: true, area: true, state: true } },
          landlord: { select: { id: true, fullName: true, email: true } },
          tenant: { select: { id: true, fullName: true, email: true } },
          agent: { select: { id: true, fullName: true, email: true } },
        },
      }),
      prisma.agreementSigningFile.deleteMany({ where: { agreementId: id } }),
    ]);

    return NextResponse.json({ success: true, data: updatedAgreement });
  } catch (error) {
    if (error instanceof SigningError)
      return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('Agreement PATCH error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await withAuth(request, ['landlord', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  const { id } = await params;

  try {
    const agreement = await prisma.agreement.findUnique({
      where: { id },
      select: {
        id: true,
        landlordId: true,
        status: true,
      },
    });

    if (!agreement) {
      return NextResponse.json({ error: 'Agreement not found' }, { status: 404 });
    }

    // Check permissions
    const canDelete = user.role === 'admin' || agreement.landlordId === user.id;

    if (!canDelete) {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    // Issued documents must retain the reviewed bytes and signature records.
    if (agreement.status !== 'draft') {
      return NextResponse.json(
        { error: 'Cannot delete fully signed or active agreements' },
        { status: 400 }
      );
    }

    // Delete agreement (cascades to signatures and rent schedule)
    await prisma.agreement.delete({
      where: { id, status: 'draft', lockStatus: 'mutable' },
    });

    return NextResponse.json({ success: true, message: 'Agreement deleted successfully' });
  } catch (error) {
    console.error('Agreement DELETE error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
