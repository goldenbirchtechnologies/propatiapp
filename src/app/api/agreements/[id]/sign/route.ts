import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { signAgreementSchema } from '@/lib/validators';
import { prisma } from '@/lib/prisma';
import { Prisma } from '@prisma/client';
import { notificationService } from '@/lib/notification-service';
import crypto from 'crypto';
import {
  createTimelineEvent,
  getAgreementWorkflow,
  getTemplateVars,
} from '@/lib/agreements/workflow';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  const { id } = await params;

  try {
    const body = await request.json();
    const validated = signAgreementSchema.parse(body);

    const agreement = await prisma.agreement.findUnique({
      where: { id },
      include: {
        landlord: { select: { id: true, fullName: true, email: true } },
        tenant: { select: { id: true, fullName: true, email: true } },
        agent: { select: { id: true, fullName: true, email: true } },
        listing: { select: { id: true, title: true } },
      },
    });

    if (!agreement) {
      return NextResponse.json({ error: 'Agreement not found' }, { status: 404 });
    }

    const workflow = getAgreementWorkflow(agreement.templateVars);
    const authorisedAgentSignatory = workflow.signatories.some(
      (signatory) =>
        signatory.id === user.id &&
        /agent|representative/i.test(signatory.role)
    );

    // Determine signer role. An assignment alone does not make the agent a signatory.
    let signerRole: 'landlord' | 'tenant' | 'agent' | null = null;
    if (agreement.landlordId === user.id) signerRole = 'landlord';
    else if (agreement.tenantId === user.id) signerRole = 'tenant';
    else if (agreement.agentId === user.id && authorisedAgentSignatory) signerRole = 'agent';

    if (!signerRole) {
      return NextResponse.json({ error: 'FORBIDDEN: Not a party to this agreement' }, { status: 403 });
    }

    // Check if already signed by this party
    const existingSignature = await prisma.agreementSignature.findFirst({
      where: { agreementId: id, signerId: user.id, role: signerRole },
    });

    if (existingSignature) {
      return NextResponse.json({ error: 'Already signed by this party' }, { status: 400 });
    }

    // Check agreement status allows signing
    const signableStatuses = ['draft', 'pending_landlord', 'pending_tenant', 'tenant_signed', 'landlord_signed'];
    if (!signableStatuses.includes(agreement.status)) {
      return NextResponse.json({ error: `Cannot sign agreement in ${agreement.status} status` }, { status: 400 });
    }

    // Create signature record
    const checksum = crypto
      .createHash('sha256')
      .update(`${agreement.id}${user.id}${new Date().toISOString()}`)
      .digest('hex');

    const signature = await prisma.agreementSignature.create({
      data: {
        agreementId: id,
        signerId: user.id,
        role: signerRole,
        ipAddress: validated.ipAddress ?? null,
        userAgent: validated.userAgent ?? null,
        consentText: validated.consentText,
        checksum,
      },
    });

    // Update agreement status based on who signed
    let newStatus = agreement.status;
    if (signerRole === 'landlord') {
      if (agreement.status === 'draft' || agreement.status === 'pending_landlord') {
        newStatus = agreement.tenantSignedAt ? 'fully_signed' : 'landlord_signed';
      }
      await prisma.agreement.update({
        where: { id },
        data: { landlordSignedAt: new Date(), status: newStatus },
      });
    } else if (signerRole === 'tenant') {
      if (agreement.status === 'draft' || agreement.status === 'pending_tenant') {
        newStatus = agreement.landlordSignedAt ? 'fully_signed' : 'tenant_signed';
      }
      await prisma.agreement.update({
        where: { id },
        data: { tenantSignedAt: new Date(), status: newStatus },
      });
    }

    // Notify other parties
    const notifyUsers = [agreement.landlord, agreement.tenant, agreement.agent]
      .filter((p): p is { id: string; fullName: string; email: string } => p !== null && p.id !== user.id);

    for (const notifyUser of notifyUsers) {
      await prisma.notification.create({
        data: {
          userId: notifyUser.id,
          type: 'agreement',
          title: 'Agreement Signed',
          body: `${user.fullName} has signed the agreement for ${agreement.listing.title}.`,
          data: { agreementId: id, signerRole },
        },
      });
    }

    // If fully signed, notify all parties and generate PDF + rent schedule
    if (newStatus === 'fully_signed') {
      for (const notifyUser of [
        agreement.landlord,
        agreement.tenant,
        agreement.agent,
      ].filter((party) => party !== null)) {
        await notificationService.notifyUsersForEvent({
          userIds: [notifyUser.id],
          type: 'agreement',
          title: 'Agreement Fully Signed',
          message: `The agreement for ${agreement.listing.title} is now fully signed by all parties.`,
          actionUrl: `/dashboard/agreements/${id}`,
          metadata: { agreementId: id, status: 'fully_signed' },
          channels: ['inapp'],
        });
      }

      // Generate PDF and rent schedule in the background
      // Using setTimeout to not block the response
      setTimeout(async () => {
        try {
          // Generate PDF
          const { generateAndSaveAgreementPDF } = await import('@/lib/pdf-generator');
          await generateAndSaveAgreementPDF(id);

          // Generate rent schedule
          const { createRentScheduleEntries } = await import('@/lib/rent-schedule');
          await createRentScheduleEntries(id);

          console.log(`Generated PDF and rent schedule for agreement ${id}`);
        } catch (error) {
          console.error(`Failed to generate PDF/schedule for agreement ${id}:`, error);
        }
      }, 100);
    }

    const signedWorkflowStatus =
      newStatus === 'fully_signed'
        ? 'executed'
        : newStatus === 'landlord_signed' || newStatus === 'tenant_signed'
          ? 'partially_signed'
          : workflow.status;
    const signedAt = new Date().toISOString();
    const vars = getTemplateVars(agreement.templateVars);
    await prisma.agreement.update({
      where: { id },
      data: {
        templateVars: {
          ...vars,
          workflow: {
            ...workflow,
            status: signedWorkflowStatus,
            signatories: workflow.signatories.map((signatory) => {
              const roleMatches =
                signerRole === 'landlord'
                  ? /landlord|owner|seller|provider/i.test(signatory.role)
                  : signerRole === 'tenant'
                    ? /tenant|buyer|guest|renter/i.test(signatory.role)
                    : /agent|representative/i.test(signatory.role);
              return roleMatches
                ? { ...signatory, status: 'signed' as const, signedAt }
                : signatory;
            }),
            timeline: [
              ...workflow.timeline,
              createTimelineEvent({
                action: 'signed',
                label: `Signed by ${signerRole}`,
                actorId: user.id,
                actorName: user.fullName,
              }),
            ],
          },
        } as unknown as Prisma.InputJsonValue,
      },
    });

    return NextResponse.json({ success: true, data: signature, status: newStatus });
  } catch (error) {
    console.error('Agreement sign error:', error);
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ error: 'Invalid request body', details: error }, { status: 400 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
