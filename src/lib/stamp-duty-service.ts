import { connectService } from './remita/connect';
import { randomUUID } from 'crypto';
import { Prisma, type StampDuty } from '@prisma/client';
import type { AuthenticatedRequest } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { sha256Hex } from '@/lib/legal-hash';
import { appendAgreementAuditEvent } from '@/lib/agreement-audit';
import { signingContext, signingFile } from './agreements/signing-service';
import { SigningError } from './agreements/signing';
import { proofKey, sampleCertificate, stampedPdf } from './agreements/stamped-pdf';
import { loadStampDutyContext } from './stamp-duty-assessment';
import {
  paymentMode,
  paymentUrl,
  verifyStampDutyPayment,
} from './stamp-duty';

type User = AuthenticatedRequest['user'];

function canIssueSample(mode: string | null) {
  return process.env.NODE_ENV !== 'production' &&
    (mode === 'sandbox' || mode === 'demo' || mode === 'connect-demo');
}

const metadata = {
  orderId: true,
  mode: true,
  serviceId: true,
  payerId: true,
  rrr: true,
  proofKey: true,
};
const supported = [
  'rental',
  'tenancy_agreement',
  'residential_lease',
  'tenancy_renewal',
  'short_let',
  'shortlet_booking',
  'shortlet_accommodation',
  'sale',
  'property_sale',
  'property_purchase',
];

async function context(id: string, user: User) {
  if (!id || typeof id !== 'string') throw new SigningError('Select an agreement.');
  const ctx = await signingContext(id, user);
  const { a } = ctx;
  if (
    !ctx.complete ||
    a.lockStatus !== 'immutable' ||
    !a.pdfContentHash ||
    !ctx.signers.every((s) => a.signatures.some((sig) => sig.signerId === s.id))
  )
    throw new SigningError('All parties must sign and finalize this agreement first.', 409);
  const quote = await loadStampDutyContext(id);
  if (!quote) throw new SigningError('Agreement unavailable.', 404);
  const duty = await prisma.stampDuty.findUnique({
    where: { agreementId: id },
    include: { evidence: { select: metadata } },
  });
  const e = duty?.evidence;
  const side = a.tenantId === user.id ? 'tenant' : a.landlordId === user.id ? 'landlord' : null;
  const mode = paymentMode();
  const serviceId =
    mode === 'sandbox'
      ? 'test'
      : mode === 'connect-demo'
        ? connectService(quote.authority.authority, quote.agreement.jurisdictionState)
        : quote.authority.serviceTypeId;
  const mismatch =
    duty &&
    (!e ||
      duty.agreementPdfHash !== a.pdfContentHash ||
      (!!duty.remitaRrr && duty.remitaRrr !== e.rrr));
  const issue =
    mismatch
      ? 'This existing payment needs reconciliation. Contact support before paying again.'
      : duty?.status === 'issued' || duty?.status === 'paid'
        ? null
        : ['exempt', 'exempt_confirmed', 'assessment_pending', 'assessment_ready', 'payment_pending', 'adjudication_pending'].includes(String(duty?.status))
          ? null
          : a.status !== 'fully_signed'
            ? 'This agreement is no longer active.'
            : !supported.includes(String(ctx.vars.agreementTypeId || a.type))
              ? 'This instrument requires an individual assessment.'
              : !quote.assessment.taxableAmount || !a.listing.state
                ? 'Check the property, amount and payment period before assessment.'
                : !quote.assessment.amount
                  ? null
                  : null;
  return { ctx, quote, duty, e, side, mode, serviceId, issue };
}

export async function dutyQuote(id: string, user: User) {
  const { ctx, quote, duty, e, side, mode, issue } = await context(id, user);
  const admin = user.role === 'admin';
  const paid = duty?.status === 'paid' || duty?.status === 'issued';
  const rrr = e?.rrr;
  const canPay =
    !!side && (!e || e.payerId === user.id || !!e.rrr) && !issue && !paid && !!quote.assessment.amount;
  const channel = e?.mode ?? mode;
  const taxIdReady = quote.taxIdVerified.landlord && quote.taxIdVerified.tenant;
  return {
    status: issue && duty && !e ? 'review' : (duty?.status ?? (quote.assessment.amount ? 'due' : 'exempt')),
    amount: Number(duty?.amount ?? quote.assessment.amount),
    rate: Number(duty?.rate ?? quote.assessment.rate),
    taxableAmount: Number(duty?.taxableAmount ?? quote.assessment.taxableAmount),
    basis: duty?.basis ?? quote.assessment.basis,
    instrument: duty?.instrument ?? quote.assessment.instrument,
    months: duty?.leaseTermMonths ?? quote.assessment.leaseTermMonths,
    authority: duty?.authority ?? quote.authority.authority,
    state: duty?.authorityState ?? quote.agreement.jurisdictionState,
    payer: duty?.payerName ?? quote.payer.name,
    liableParty: quote.liableSide,
    paidBy: e?.payerId ?? null,
    corporateParty: quote.corporateParty,
    taxIdVerified: quote.taxIdVerified,
    taxIdReady,
    assessmentPortal: duty?.assessmentPortal ?? 'nrs_rev360',
    assessmentReference: duty?.assessmentReference ?? null,
    assessmentUrl: duty?.assessmentUrl ?? process.env.NRS_REV360_URL ?? null,
    adjudicationReference: duty?.adjudicationReference ?? null,
    exemptionReason: duty?.exemptionReason ?? (quote.assessment.amount ? null : 'Annual value is below the configured statutory threshold.'),
    mode: channel,
    issue,
    canPay,
    canRequestAssessment: canPay && taxIdReady && !duty?.assessmentReference && duty?.status !== 'assessment_pending',
    taxIdRequiredForLiveAssessment: mode === 'live' && !taxIdReady,
    canRecordAssessment: !!side && !issue && !paid && !rrr && !!quote.assessment.amount,
    canRequestAdjudication:
      !!side &&
      !issue &&
      !quote.assessment.amount &&
      duty?.status !== 'exempt_confirmed' &&
      duty?.status !== 'adjudication_pending',
    canConfirmAdjudication: admin && !issue && duty?.status === 'adjudication_pending',
    rrr: side || admin ? rrr : null,
    paymentUrl: canPay && rrr ? paymentUrl(rrr) : null,
    canVerify: !!rrr && !issue && !paid && (admin || !!side),
    canAttach: admin && !issue && ['assessment_ready', 'payment_pending', 'paid'].includes(String(duty?.status)),
    canFinish: !!e && !issue && duty?.status === 'paid' && canIssueSample(channel) && (admin || !!side),
    number: !issue ? duty?.certificateNumber : null,
    proof: !issue ? e?.proofKey : null,
    hash: ctx.a.pdfContentHash,
  };
}

export async function beginDuty(
  id: string,
  user: User,
  expectedAmount: number,
  expectedHash: string
) {
  return requestAssessment(id, user, expectedAmount, expectedHash);
}

/** Create a Rev360 assessment task. This never creates a standalone Remita bill. */
export async function requestAssessment(id: string, user: User, expectedAmount: number, expectedHash: string) {
  const { ctx, quote, duty, side, issue } = await context(id, user);
  if (!side) throw new SigningError('Only a principal party can request an assessment.', 403);
  if (issue) throw new SigningError(issue, 409);
  if (!quote.assessment.amount) throw new SigningError('No duty is payable under the current assessment.', 409);
  assertTaxIdReadyForLiveAssessment(quote.taxIdVerified, paymentMode());
  const file = await signingFile(ctx);
  if (file.currentHash !== ctx.a.pdfContentHash || expectedHash !== file.currentHash || expectedAmount !== quote.assessment.amount)
    throw new SigningError('The quote or signed document changed. Refresh and review it.', 409);
  if (duty?.assessmentReference || duty?.status === 'assessment_pending') return;
  const orderId = 'REV360-' + randomUUID().replace(/-/g, '').slice(0, 20).toUpperCase();
  if (!duty) {
    await prisma.stampDuty.create({
      data: {
        agreementId: id,
        amount: quote.assessment.amount,
        instrument: quote.assessment.instrument,
        rate: quote.assessment.rate,
        taxableAmount: quote.assessment.taxableAmount,
        basis: quote.assessment.basis,
        leaseTermMonths: quote.assessment.leaseTermMonths,
        authority: quote.authority.authority,
        authorityState: quote.agreement.jurisdictionState,
        payerType: quote.payer.type,
        payerName: quote.payer.name,
        payerRcNumber: quote.payer.rcNumber,
        agreementPdfHash: file.currentHash,
        assessmentPortal: 'nrs_rev360',
        assessmentUrl: process.env.NRS_REV360_URL || null,
        status: 'assessment_pending',
        evidence: { create: { mode: 'nrs_rev360', orderId, payerId: user.id, serviceId: 'rev360' } },
      },
    });
  } else {
    await prisma.$transaction([
      prisma.stampDuty.update({ where: { id: duty.id }, data: { status: 'assessment_pending', assessmentPortal: 'nrs_rev360', assessmentUrl: process.env.NRS_REV360_URL || null } }),
      prisma.stampDutyEvidence.upsert({
        where: { stampDutyId: duty.id },
        update: { mode: 'nrs_rev360', payerId: user.id, serviceId: 'rev360' },
        create: { stampDutyId: duty.id, mode: 'nrs_rev360', orderId, payerId: user.id, serviceId: 'rev360' },
      }),
    ]);
  }
  await appendAgreementAuditEvent(prisma, {
    agreementId: id,
    actorId: user.id,
    action: 'stamp_duty_assessment_requested',
    payload: { portal: 'nrs_rev360', amount: quote.assessment.amount, authority: quote.authority.authority, payer: quote.payer.name },
  });
}

export async function recordAssessment(id: string, user: User, reference: string, rrr?: string | null) {
  const { ctx, quote, duty, side, issue, mode, serviceId } = await context(id, user);
  if (!side && user.role !== 'admin') throw new SigningError('Only a principal party or administrator can record an assessment.', 403);
  if (issue) throw new SigningError(issue, 409);
  if (!quote.assessment.amount) throw new SigningError('This agreement is exempt; request an optional adjudication instead.', 409);
  assertTaxIdReadyForLiveAssessment(quote.taxIdVerified, mode);
  if (!/^[A-Za-z0-9][A-Za-z0-9./_-]{2,79}$/.test(reference)) throw new SigningError('Enter the official NRS Rev360 assessment reference.');
  if (rrr && !/^\d{12}$/.test(rrr)) throw new SigningError('Enter a valid Remita RRR, if Remita was offered for this assessment.');
  if (duty?.paidAt || duty?.status === 'paid' || duty?.status === 'issued')
    throw new SigningError('This assessment has already been settled.', 409);
  if (duty?.assessmentReference && duty.assessmentReference !== reference)
    throw new SigningError('The recorded assessment reference does not match.', 409);
  if (duty?.remitaRrr) {
    if (duty.remitaRrr === rrr && duty.assessmentReference === reference) return;
    throw new SigningError('This assessment already has a payment reference.', 409);
  }
  const file = await signingFile(ctx);
  const orderId = duty?.evidence?.orderId ?? 'REV360-' + randomUUID().replace(/-/g, '').slice(0, 20).toUpperCase();
  const paymentModeForAssessment = rrr ? (mode || 'external') : 'nrs_rev360';
  const service = paymentModeForAssessment === 'connect-demo' ? serviceId : 'rev360';
  if (!service) throw new SigningError('Configure the RemitaConnect biller and product before recording payment.', 409);
  const evidence = { mode: paymentModeForAssessment, serviceId: service, rrr: rrr || null };
  if (!duty) {
    await prisma.stampDuty.create({
      data: {
        agreementId: id,
        amount: quote.assessment.amount,
        instrument: quote.assessment.instrument,
        rate: quote.assessment.rate,
        taxableAmount: quote.assessment.taxableAmount,
        basis: quote.assessment.basis,
        leaseTermMonths: quote.assessment.leaseTermMonths,
        authority: quote.authority.authority,
        authorityState: quote.agreement.jurisdictionState,
        payerType: quote.payer.type,
        payerName: quote.payer.name,
        payerRcNumber: quote.payer.rcNumber,
        agreementPdfHash: file.currentHash,
        assessmentPortal: 'nrs_rev360',
        assessmentReference: reference,
        assessmentUrl: process.env.NRS_REV360_URL || null,
        remitaRrr: rrr || null,
        status: rrr ? 'payment_pending' : 'assessment_ready',
        evidence: { create: { ...evidence, orderId, payerId: user.id } },
      },
    });
  } else {
    await prisma.$transaction([
      prisma.stampDuty.update({
        // Bind the write to the unchanged duty row. A concurrent settlement or new RRR wins.
        where: {
          id: duty.id, agreementId: id, status: duty.status, paidAt: null,
          assessmentReference: duty.assessmentReference, remitaRrr: null,
        },
        data: { assessmentReference: reference, remitaRrr: rrr || null, status: rrr ? 'payment_pending' : 'assessment_ready' },
      }),
      prisma.stampDutyEvidence.upsert({
        where: { stampDutyId: duty.id },
        update: evidence,
        create: { ...evidence, stampDutyId: duty.id, orderId, payerId: user.id },
      }),
    ]);
  }
  await appendAgreementAuditEvent(prisma, { agreementId: id, actorId: user.id, action: 'stamp_duty_assessment_recorded', payload: { assessmentReference: reference, rrr: rrr || null, paymentMode: paymentModeForAssessment } });
}

function assertTaxIdReadyForLiveAssessment(
  taxIdVerified: { landlord: boolean; tenant: boolean },
  mode: string | null
) {
  if (mode === 'live' && (!taxIdVerified.landlord || !taxIdVerified.tenant)) {
    throw new SigningError('Both parties must complete TIN verification before the official stamp-duty assessment can be submitted.', 409);
  }
}

export async function requestExemptAdjudication(id: string, user: User) {
  const { ctx, quote, duty, side, issue } = await context(id, user);
  if (!side) throw new SigningError('Only a principal party can request adjudication.', 403);
  if (issue) throw new SigningError(issue, 409);
  if (quote.assessment.amount > 0) throw new SigningError('This agreement is chargeable; use the Rev360 assessment workflow.', 409);
  if (duty?.status === 'exempt_confirmed') return;
  const file = await signingFile(ctx);
  const orderId = duty?.evidence?.orderId ?? 'EXEMPT-' + randomUUID().replace(/-/g, '').slice(0, 20).toUpperCase();
  if (!duty) {
    await prisma.stampDuty.create({
      data: {
        agreementId: id,
        amount: 0,
        instrument: quote.assessment.instrument,
        rate: quote.assessment.rate,
        taxableAmount: quote.assessment.taxableAmount,
        basis: quote.assessment.basis,
        leaseTermMonths: quote.assessment.leaseTermMonths,
        authority: quote.authority.authority,
        authorityState: quote.agreement.jurisdictionState,
        payerType: quote.payer.type,
        payerName: quote.payer.name,
        payerRcNumber: quote.payer.rcNumber,
        agreementPdfHash: file.currentHash,
        assessmentPortal: 'nrs_rev360',
        exemptionReason: 'Annual value is below the configured statutory threshold.',
        adjudicationRequestedAt: new Date(),
        status: 'adjudication_pending',
        evidence: { create: { mode: 'nrs_rev360', orderId, payerId: user.id, serviceId: 'rev360' } },
      },
    });
  } else {
    await prisma.stampDuty.update({ where: { id: duty.id }, data: { status: 'adjudication_pending', adjudicationRequestedAt: new Date(), exemptionReason: 'Annual value is below the configured statutory threshold.' } });
  }
  await appendAgreementAuditEvent(prisma, { agreementId: id, actorId: user.id, action: 'stamp_duty_exemption_adjudication_requested', payload: { portal: 'nrs_rev360', amount: 0, taxableAmount: quote.assessment.taxableAmount } });
}

export async function confirmExemptAdjudication(id: string, user: User, reference: string, document?: Buffer) {
  if (user.role !== 'admin') throw new SigningError('Administrator access required.', 403);
  if (!/^[A-Za-z0-9][A-Za-z0-9./_-]{2,79}$/.test(reference)) throw new SigningError('Enter the official exemption or nominal-stamp reference.');
  const duty = await prisma.stampDuty.findUnique({ where: { agreementId: id }, include: { evidence: true } });
  if (!duty || duty.amount.toString() !== '0') throw new SigningError('No exempt assessment is pending.', 409);
  const data: Prisma.StampDutyUpdateInput = { status: 'exempt_confirmed', adjudicationReference: reference, adjudicationConfirmedAt: new Date() };
  await prisma.$transaction(async (tx) => {
    await tx.stampDuty.update({ where: { id: duty.id }, data });
    if (document?.length) {
      await tx.stampDutyEvidence.update({ where: { stampDutyId: duty.id }, data: { adjudicationDocument: document, adjudicationHash: sha256Hex(document), reviewedBy: user.id } });
    }
    await appendAgreementAuditEvent(tx, { agreementId: id, actorId: user.id, action: 'stamp_duty_exemption_adjudication_confirmed', payload: { reference, documentHash: document ? sha256Hex(document) : null } });
  });
}

async function checkedFile(duty: StampDuty) {
  const file = await prisma.agreementSigningFile.findUnique({
    where: { agreementId: duty.agreementId },
    select: {
      current: true,
      currentHash: true,
      agreement: { select: { pdfContentHash: true, lockStatus: true } },
    },
  });
  if (
    !file ||
    file.agreement.lockStatus !== 'immutable' ||
    file.agreement.pdfContentHash !== duty.agreementPdfHash ||
    file.currentHash !== duty.agreementPdfHash ||
    sha256Hex(file.current) !== file.currentHash
  )
    throw new SigningError('The signed agreement failed verification.', 409);
  return file.current;
}

async function notify(tx: Prisma.TransactionClient, id: string, title: string, body: string) {
  const a = await tx.agreement.findUniqueOrThrow({
    where: { id },
    select: { signatures: { select: { signerId: true } }, agentId: true },
  });
  const ids = new Set(a.signatures.map((s) => s.signerId));
  if (a.agentId) ids.add(a.agentId);
  await tx.notification.createMany({
    data: [...ids].map((userId) => ({
      userId,
      title,
      body,
      type: 'agreement' as const,
      data: { agreementId: id },
    })),
  });
}

async function issue(id: string, review?: { number: string; pdf: Buffer; admin: string }) {
  const duty = await prisma.stampDuty.findUniqueOrThrow({
    where: { agreementId: id },
    include: { evidence: { select: metadata } },
  });
  const e = duty.evidence;
  if (duty.status === 'issued') return;
  if (!e || !duty.authority || (!duty.paidAt && !review) || (duty.paidAt && duty.status !== 'paid'))
    throw new SigningError('A verified payment is required.', 409);
  if (e.mode === 'live' && !review) return;
  if (!review && !canIssueSample(e.mode)) throw new SigningError('Attach the official NRS certificate before issuing the stamped copy.');
  const signed = await checkedFile(duty);
  const number = review?.number ?? 'SAMPLE-' + (e.rrr || duty.assessmentReference || e.orderId);
  const certificate = review?.pdf ?? (await sampleCertificate(number));
  const certificateHash = sha256Hex(certificate);
  const proof = proofKey({ ...duty, certificateNumber: number, certificateHash }, e.mode);
  const pdf = await stampedPdf(signed, certificate, {
    proof,
    mode: review ? 'live' : e.mode,
    number,
    amount: Number(duty.amount),
    rrr: e.rrr || duty.assessmentReference || e.orderId,
    paidAt: duty.paidAt!,
    authority: duty.authority || 'NRS',
  });
  await prisma.$transaction(
    async (tx) => {
      const result = await tx.stampDuty.updateMany({
        where: { id: duty.id, status: 'paid' },
        data: {
          certificateNumber: number,
          // Other deal dashboards treat a certificate URL as proof of live remittance.
          certificateUrl: review
            ? '/api/stamp-duty/download?agreementId=' + encodeURIComponent(id) + '&file=certificate'
            : null,
          certificateHash,
          linkageHash: proof,
          issuedAt: new Date(),
          status: 'issued',
        },
      });
      if (!result.count) return;
      if (
        review &&
        (await tx.stampDuty.findFirst({
          where: {
            id: { not: duty.id },
            OR: [{ certificateHash }, { authority: duty.authority, certificateNumber: number }],
          },
          select: { id: true },
        }))
      )
        throw new SigningError('That certificate is already linked to another agreement.', 409);
      await tx.stampDutyEvidence.update({
        where: { stampDutyId: duty.id },
        data: {
          proofKey: proof,
          reviewedBy: review?.admin,
          certificate,
          stampedPdf: pdf,
          stampedHash: sha256Hex(pdf),
        },
      });
      await notify(
        tx,
        id,
        review ? 'Stamped agreement ready' : 'Sample stamped agreement ready',
        'Download the signed agreement and certificate from Agreements.'
      );
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  );
}

export async function attachCertificate(
  id: string,
  user: User,
  number: string,
  pdf: Buffer,
  rrr: string
) {
  if (user.role !== 'admin') throw new SigningError('Administrator access required.', 403);
  if (
    !/^[a-zA-Z0-9][a-zA-Z0-9./_-]{2,79}$/.test(number) ||
    !pdf.length ||
    pdf.length > 5 * 1024 * 1024
  )
    throw new SigningError('Enter a certificate reference and a PDF up to 5 MB.');
  const { e, duty, issue: problem } = await context(id, user);
  if (problem || !e || (rrr && rrr !== e.rrr && rrr !== duty?.assessmentReference))
    throw new SigningError('Check the assessment or payment reference.', 409);
  if (duty && !duty.paidAt) {
    await prisma.stampDuty.update({ where: { id: duty.id }, data: { status: 'paid', paidAt: new Date(), transactionId: duty.assessmentReference || rrr || null } });
  }
  await issue(id, { number, pdf, admin: user.id });
}

export async function checkDuty(id: string, user: User, rrr: string, simulate: boolean) {
  const { side, e, issue: problem } = await context(id, user);
  if (!side && user.role !== 'admin')
    throw new SigningError('Only a principal party or administrator can check payment.', 403);
  if (problem || !rrr || rrr !== e?.rrr)
    throw new SigningError(problem || 'Check the payment reference.', 409);
  if (simulate && (e.mode !== 'sandbox' || e.payerId !== user.id))
    throw new SigningError('Simulation is unavailable.', 403);
  await settleDuty(rrr, simulate);
}

// Webhooks and manual refresh use the same verifier. Never accept a posted
// status, amount or certificate URL as evidence of settlement.
export async function settleDuty(rrr: string, simulate = false) {
  const e = await prisma.stampDutyEvidence.findUnique({
    where: { rrr },
    select: { ...metadata, stampDuty: true },
  });
  if (!e || e.stampDuty.remitaRrr !== rrr)
    throw new SigningError('Payment order unavailable.', 404);
  const d = e.stampDuty;
  if (d.status === 'issued') return;
  if (e.mode !== paymentMode())
    throw new SigningError('The original payment channel is unavailable.', 503);
  if (d.status !== 'paid') {
    await checkedFile(d);
    if (e.mode === 'sandbox' && !simulate) return;
    const result =
      e.mode === 'sandbox'
        ? {
            paid: true,
            failed: false,
            orderId: e.orderId,
            amount: Number(d.amount),
            transactionId: rrr,
          }
        : await verifyStampDutyPayment(rrr, e.serviceId);
    const where = { id: d.id, paidAt: null, remitaRrr: rrr };
    if (!result.paid) {
      if (result.failed)
        await prisma.stampDuty.updateMany({ where, data: { status: 'payment_failed' } });
      return;
    }
    if (result.orderId !== e.orderId || result.amount !== Number(d.amount))
      throw new SigningError('The payment amount or order does not match. Contact support.', 409);
    await prisma.$transaction(async (tx) => {
      const changed = await tx.stampDuty.updateMany({
        where,
        data: { status: 'paid', transactionId: result.transactionId, paidAt: new Date() },
      });
      if (changed.count && e.mode === 'live')
        await notify(
          tx,
          d.agreementId,
          'Stamp duty payment verified',
          'Waiting for the authority certificate. No further payment is needed.'
        );
    });
  }
  await issue(d.agreementId);
}

export async function verifyEvidence(key: string) {
  if (!/^[0-9a-f]{64}$/.test(key)) throw new SigningError('Unknown verification code.', 404);
  const e = await prisma.stampDutyEvidence.findUnique({
    where: { proofKey: key },
    include: { stampDuty: true },
  });
  const d = e?.stampDuty;
  if (
    !d ||
    d.status !== 'issued' ||
    !d.issuedAt ||
    !e?.certificate ||
    !e.stampedPdf ||
    d.linkageHash !== key ||
    (!e.rrr && !d.assessmentReference) ||
    (e.rrr && e.rrr !== d.remitaRrr) ||
    proofKey(d, e.mode) !== key ||
    sha256Hex(e.certificate) !== d.certificateHash ||
    sha256Hex(e.stampedPdf) !== e.stampedHash
  )
    throw new SigningError('No matching verified record.', 404);
  await checkedFile(d);
  return { e, d };
}

export async function downloadDuty(id: string, user: User, certificate: boolean) {
  const { a } = await signingContext(id, user);
  if (!a.stampDuty?.linkageHash) throw new SigningError('Certificate not yet available.', 404);
  const { e, d } = await verifyEvidence(a.stampDuty.linkageHash);
  if (d.agreementId !== id) throw new SigningError('Document mismatch.', 409);
  return { bytes: (certificate ? e.certificate : e.stampedPdf)!, sample: d.certificateNumber?.startsWith('SAMPLE-') ?? false };
}
