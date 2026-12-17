import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { signAgreementSchema } from '@/lib/validators';
import {
  computeAgreementIntegrityChain,
  computeSignatureBindingHash,
  sha256Hex,
} from '@/lib/legal-hash';
import { createTimelineEvent } from '@/lib/agreements/workflow';
import {
  buildSigningFile,
  resolveSigners,
  signingContext,
  signingFile,
  signingFailure,
} from '@/lib/agreements/signing-service';
import { stampPdf } from '@/lib/agreements/signing-pdf';
import {
  consentText,
  consentVersion,
  normalizeName,
  SigningError,
  type SigningState,
} from '@/lib/agreements/signing';
import {
  consumeAgreementSignatureVerification,
} from '@/lib/agreement-signature-verification';
import { appendAgreementAuditEvent } from '@/lib/agreement-audit';
import { createRentScheduleEntries } from '@/lib/rent-schedule';
import { findAgreementType, stringFrom } from '@/lib/agreements/catalog';
import { getRoleRedirectPath } from '@/lib/auth';
import { sendBrandedEmailToUser } from '@/lib/email/event-delivery';
import { renderAgreementSignedEmail } from '@/lib/email/templates/agreement-signed';

type Params = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: Params) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const ctx = await signingContext((await params).id, auth.user);
    const { a, workflow, signers, actions, canSign, complete, canConfigure } = ctx;
    const file = await signingFile(ctx);
    const result: SigningState = {
      title: a.listing.title,
      source: ctx.vars.sourceDocument ? 'Uploaded agreement' : 'Generated agreement',
      hash: file.currentHash,
      status: workflow.status,
      sequential: workflow.signatureMode === 'sequential',
      signers: signers.map((s, i) => ({
        name: s.name,
        role: s.role,
        signedAt: s.signedAt,
        mine: i === ctx.index,
        invited: ['invited', 'viewed'].includes(s.status),
        ...(canConfigure && i > 1 ? { email: s.email } : {}),
      })),
      fields: file.fields,
      actions,
      canSign,
      verificationRequired: canSign,
      complete,
      canConfigure,
    };
    return NextResponse.json(result, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (e) {
    return signingFailure(e);
  }
}

const placement = z
  .object({
    page: z.number().int().positive(),
    x: z.number().min(0),
    y: z.number().min(0),
    width: z.number().min(0.05).max(0.45),
    height: z.number().min(0.02).max(0.2),
  })
  .refine((p) => p.x + p.width <= 1 && p.y + p.height <= 1);
const configuration = z.object({
  additional: z
    .array(z.object({ role: z.string().trim().min(2).max(80), email: z.string().trim().email() }))
    .max(6),
  sequential: z.boolean(),
  positions: z.array(placement.nullable()).max(8),
  hash: z.string(),
});

export async function PATCH(request: NextRequest, { params }: Params) {
  const auth = await withAuth(request, ['admin', 'landlord', 'agent', 'estate_manager']);
  if (auth instanceof NextResponse) return auth;
  try {
    const ctx = await signingContext((await params).id, auth.user);
    if (!ctx.canConfigure) throw new SigningError('Only draft agreements can be configured.', 403);
    const parsed = configuration.safeParse(await request.json());
    if (!parsed.success)
      throw new SigningError('Check signer emails, roles and signature positions.');
    const { additional, sequential, positions, hash } = parsed.data;
    const { a, workflow, vars } = ctx;
    const file = await signingFile(ctx);
    if (hash !== file.currentHash)
      throw new SigningError('Refresh the agreement before making changes.', 409);
    workflow.signatories = await resolveSigners([
      ...ctx.signers.slice(0, 2),
      ...additional.map((p, i) => ({
        ...p,
        name: '',
        order: i + 3,
        status: 'not_invited' as const,
      })),
    ]);
    workflow.signatureMode = sequential ? 'sequential' : 'parallel';
    workflow.timeline.push(
      createTimelineEvent({
        action: 'configured',
        label: 'Signature fields updated',
        actorId: auth.user.id,
        actorName: auth.user.fullName,
      })
    );
    const nextVars = { ...vars, workflow, signaturePositions: positions };
    const data = await buildSigningFile({ ...ctx, vars: nextVars, signers: workflow.signatories });
    await prisma.$transaction([
      prisma.agreement.update({
        where: { id: a.id, updatedAt: a.updatedAt, status: 'draft' },
        data: { templateVars: nextVars as unknown as Prisma.InputJsonValue },
      }),
      prisma.agreementSigningFile.update({ where: { agreementId: a.id, currentHash: hash }, data }),
    ]);
    return NextResponse.json({ success: true });
  } catch (e) {
    return signingFailure(e);
  }
}

export async function POST(request: NextRequest, { params }: Params) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const { user } = auth;
  try {
    const { id } = await params;
    const parsed = signAgreementSchema.safeParse(await request.json());
    if (!parsed.success)
      throw new SigningError('Review the agreement, add your signature and confirm consent.');
    const { hash, signature, method, verificationId } = parsed.data;
    const ctx = await signingContext(id, user);
    const { a, workflow, index, signers, vars } = ctx;
    if (index < 0) throw new SigningError('You are not a named signer.', 403);
    if (!ctx.canSign) throw new SigningError('This agreement is not awaiting your signature.', 409);
    const signer = signers[index];
    if (
      method === 'type' &&
      (signature.length > 160 ||
        /[\r\n\t]/.test(signature) ||
        normalizeName(signature) !== normalizeName(signer.name))
    )
      throw new SigningError('Type your full name as shown on the agreement.');
    const file = await signingFile(ctx);
    if (hash !== file.currentHash || file.fields.length !== signers.length)
      throw new SigningError('This version changed. Refresh and review the updated PDF.', 409);
    const signedAt = new Date(),
      at = signedAt.toISOString();
    const bytes = await stampPdf(file.current, file.fields[index], method, signature, signedAt);
    const nextHash = sha256Hex(bytes);
    const ip = request.headers.get('x-real-ip')?.slice(0, 80) ?? null;
    const bindingHash = computeSignatureBindingHash(hash, user.id, signedAt, ip);
    signer.status = 'signed';
    signer.signedAt = at;
    const next = signers.find((s) => s.status !== 'signed');
    if (next && workflow.signatureMode === 'sequential') {
      next.status = 'invited';
      next.invitedAt = at;
    }
    const complete = !next;
    workflow.status = complete ? 'executed' : 'partially_signed';
    workflow.timeline.push(
      createTimelineEvent({
        action: 'signed',
        label: signer.role + ' signed',
        actorId: user.id,
        actorName: signer.name,
      })
    );
    const status = complete
      ? 'fully_signed'
      : signers[0].status === 'signed'
        ? 'landlord_signed'
        : signers[1].status === 'signed'
          ? 'tenant_signed'
          : a.status;
    const role =
      index === 0
        ? 'landlord'
        : index === 1
          ? 'tenant'
          : user.id === a.agentId
            ? 'agent'
            : 'additional';
    await prisma.$transaction(
      async (tx) => {
        // Update the bytes while the agreement is still mutable. The database
        // trigger freezes signing files as soon as the agreement becomes
        // immutable; the surrounding transaction keeps this atomic.
        await tx.agreementSigningFile.update({
          where: { agreementId: id, currentHash: hash },
          data: { current: bytes, currentHash: nextHash },
        });
        const verification = await consumeAgreementSignatureVerification(tx, {
          agreementId: id,
          signerId: user.id,
          verificationId,
          documentHash: hash,
        });
        await tx.agreement.update({
          where: { id, updatedAt: a.updatedAt, status: a.status, lockStatus: 'mutable' },
          data: {
            status,
            templateVars: { ...vars, workflow } as unknown as Prisma.InputJsonValue,
            ...(index === 0
              ? { landlordSignedAt: signedAt }
              : index === 1
                ? { tenantSignedAt: signedAt }
                : {}),
            ...(complete
              ? {
                  finalizedAt: signedAt,
                  lockStatus: 'immutable',
                  pdfUrl: '/api/agreements/' + id + '/pdf',
                  pdfContentHash: nextHash,
                  integrityChainHash: computeAgreementIntegrityChain(
                    [...a.signatures.map((s) => s.bindingHash || ''), bindingHash],
                    nextHash,
                    signedAt
                  ),
                }
              : {}),
          },
        });
        await tx.agreementSignature.create({
          data: {
            agreementId: id,
            signerId: user.id,
            role,
            signedAt,
            ipAddress: ip,
            userAgent: request.headers.get('user-agent')?.slice(0, 500),
            consentText: consentText + ' (' + method + ')',
            consentVersion,
            documentHash: hash,
            bindingHash,
            checksum: nextHash,
            verificationMethod: 'otp',
            verificationChannel: verification.channel,
            verificationDestination: verification.destination,
            verificationId: verification.id,
            verifiedAt: verification.verifiedAt,
          },
        });
        await appendAgreementAuditEvent(tx, {
          agreementId: id,
          actorId: user.id,
          action: 'agreement_signed',
          payload: {
            signerName: signer.name,
            signerEmail: signer.email,
            role,
            method,
            consentText,
            consentVersion,
            documentHash: hash,
            signedPdfHash: nextHash,
            bindingHash,
            verificationId: verification.id,
          },
          ipAddress: ip,
          userAgent: request.headers.get('user-agent')?.slice(0, 500) ?? null,
        });
        if (complete) {
          await appendAgreementAuditEvent(tx, {
            agreementId: id,
            actorId: user.id,
            action: 'agreement_finalized',
            payload: { pdfContentHash: nextHash, integrityChainHash: computeAgreementIntegrityChain(
              [...a.signatures.map((s) => s.bindingHash || ''), bindingHash],
              nextHash,
              signedAt
            ) },
            ipAddress: ip,
            userAgent: request.headers.get('user-agent')?.slice(0, 500) ?? null,
          });
        }
        const recipients = await tx.user.findMany({
          where: {
            id: {
              in: [
                ...signers.filter((s) => s.status !== 'not_invited').map((s) => s.id),
                a.agentId,
              ].filter((v): v is string => !!v && v !== user.id),
            },
          },
          select: { id: true, role: true },
        });
        await tx.notification.createMany({
          data: recipients.map((r) => ({
            userId: r.id,
            type: 'agreement',
            title: complete
              ? 'Signed agreement ready'
              : next?.id === r.id
                ? 'Your signature is needed'
                : 'Agreement signed',
            body: signer.name + ' signed the agreement for ' + a.listing.title + '.',
            data: {
              agreementId: id,
              actionUrl: getRoleRedirectPath(r.role) + '/agreements/' + id + '/sign',
            },
          })),
        });
      },
      { timeout: 20000 }
    );

    const recipientIds = Array.from(
      new Set(
        [
          ...signers
            .filter((candidate) => candidate.status !== 'not_invited')
            .map((candidate) => candidate.id),
          a.agentId,
        ].filter((recipientId): recipientId is string => !!recipientId && recipientId !== user.id),
      ),
    );
    const emailRecipients = await prisma.user.findMany({
      where: { id: { in: recipientIds } },
      select: { id: true, role: true, fullName: true },
    });
    await Promise.allSettled(
      emailRecipients.map((recipient) =>
        sendBrandedEmailToUser({
          userId: recipient.id,
          type: 'agreement',
          email: renderAgreementSignedEmail({
            recipientName: recipient.fullName,
            signerName: signer.name,
            propertyTitle: a.listing.title,
            agreementId: id,
            fullySignedNow: complete,
            actionUrl: `${getRoleRedirectPath(recipient.role)}/agreements/${id}/sign`,
          }),
        }),
      ),
    );

    const type = findAgreementType(stringFrom(vars.agreementTypeId));
    if (
      complete &&
      a.type === 'rental' &&
      (!type || ['tenancy_agreement', 'residential_lease', 'tenancy_renewal'].includes(type.id))
    )
      await createRentScheduleEntries(id).catch(() =>
        console.error('Rent schedule failed for agreement', id)
      );
    return NextResponse.json({ success: true, status });
  } catch (e) {
    return signingFailure(e);
  }
}
