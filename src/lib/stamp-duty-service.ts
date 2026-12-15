import { connectService } from './remita/connect';
import { randomUUID } from 'crypto';
import { Prisma, type StampDuty } from '@prisma/client';
import type { AuthenticatedRequest } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { sha256Hex } from '@/lib/legal-hash';
import { signingContext, signingFile } from './agreements/signing-service';
import { SigningError } from './agreements/signing';
import { proofKey, sampleCertificate, stampedPdf } from './agreements/stamped-pdf';
import { loadStampDutyContext } from './stamp-duty-assessment';
import {
  initiateStampDutyPayment,
  paymentMode,
  paymentUrl,
  verifyStampDutyPayment,
} from './stamp-duty';

type User = AuthenticatedRequest['user'];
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
  // NRS circular 2026/04, schedule items 15 and 22. The project estimate
  // cannot determine statutory exemptions or the long-lease band.
  const { instrument, annualRent, leaseTermMonths } = quote.assessment;
  const reviewLive =
    mode === 'live' &&
    (instrument === 'sale_conveyance'
      ? annualRent <= 10_000_000
      : instrument === 'short_let' || annualRent < 1_000_000 || leaseTermMonths > 84);
  const issue =
    duty && (!e || duty.agreementPdfHash !== a.pdfContentHash || duty.remitaRrr !== e.rrr)
      ? 'This existing payment needs reconciliation. Contact support before paying again.'
      : duty?.status === 'issued' || duty?.status === 'paid'
        ? null
        : e && e.mode !== mode
          ? 'The original payment channel is unavailable. Contact support.'
          : duty?.remitaRrr
            ? null
            : a.status !== 'fully_signed'
              ? 'This agreement is no longer active.'
              : reviewLive || !supported.includes(String(ctx.vars.agreementTypeId || a.type))
                ? 'This instrument requires an individual assessment.'
                : !quote.assessment.taxableAmount || !a.listing.state
                  ? 'Check the property, amount and payment period before assessment.'
                  : !quote.assessment.amount
                    ? null
                    : !mode || !serviceId
                      ? mode === 'connect-demo'
                        ? 'No reviewed RemitaConnect stamp duty product is configured for this authority.'
                        : 'Remita is not configured for this authority.'
                      : null;
  return { ctx, quote, duty, e, side, mode, serviceId, issue };
}

export async function dutyQuote(id: string, user: User) {
  const { ctx, quote, duty, e, side, mode, issue } = await context(id, user);
  const admin = user.role === 'admin';
  const paid = duty?.status === 'paid' || duty?.status === 'issued';
  const rrr = e?.rrr;
  const canPay =
    !!side && (!e || e.payerId === user.id) && !issue && !paid && !!quote.assessment.amount;
  const channel = e?.mode ?? mode;
  return {
    status:
      issue && duty && !e
        ? 'review'
        : (duty?.status ?? (quote.assessment.amount ? 'due' : 'exempt')),
    amount: Number(duty?.amount ?? quote.assessment.amount),
    rate: Number(duty?.rate ?? quote.assessment.rate),
    taxableAmount: Number(duty?.taxableAmount ?? quote.assessment.taxableAmount),
    basis: duty?.basis ?? quote.assessment.basis,
    instrument: duty?.instrument ?? quote.assessment.instrument,
    months: duty?.leaseTermMonths ?? quote.assessment.leaseTermMonths,
    authority: duty?.authority ?? quote.authority.authority,
    state: duty?.authorityState ?? quote.agreement.jurisdictionState,
    payer: duty?.payerName ?? (side ? quote.payers[side].name : null),
    mode: channel,
    issue,
    canPay,
    rrr: side || admin ? rrr : null,
    paymentUrl: canPay && rrr ? paymentUrl(rrr) : null,
    canVerify: !!rrr && !issue && !paid && (admin || !!side),
    canAttach: admin && !issue && duty?.status === 'paid' && channel === 'live',
    canFinish: !!e && !issue && duty?.status === 'paid' && channel !== 'live' && (admin || !!side),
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
  const { ctx, quote, duty, e, side, mode, serviceId, issue } = await context(id, user);
  if (!side || (e && user.id !== e.payerId))
    throw new SigningError('Only the paying party may start this payment.', 403);
  if (issue) throw new SigningError(issue, 409);
  if (!mode || !serviceId || !quote.assessment.amount || duty?.paidAt)
    throw new SigningError('No duty is payable.', 409);
  const file = await signingFile(ctx);
  const { amount, instrument, rate, taxableAmount, basis, leaseTermMonths, annualRent } =
    quote.assessment;
  if (
    file.currentHash !== ctx.a.pdfContentHash ||
    expectedHash !== file.currentHash ||
    expectedAmount !== amount
  )
    throw new SigningError('The quote or signed document changed. Refresh and review it.', 409);
  if (e?.rrr) return;
  const payer = quote.payers[side];
  if (
    e &&
    (e.serviceId !== serviceId || Number(duty?.amount) !== amount || duty?.payerName !== payer.name)
  )
    throw new SigningError('The pending order requires reconciliation.', 409);
  // Persist one stable order before contacting the gateway. Concurrent requests
  // compete for the unique agreement row, and retries reuse the order.
  const orderId = e?.orderId ?? randomUUID().replace(/-/g, '').slice(0, 24);
  const record =
    duty ??
    (await prisma.stampDuty.create({
      data: {
        agreementId: id,
        amount,
        instrument,
        rate,
        taxableAmount,
        basis,
        leaseTermMonths,
        authority: quote.authority.authority,
        authorityState: quote.agreement.jurisdictionState,
        payerType: payer.type,
        payerName: payer.name,
        payerRcNumber: payer.rcNumber,
        agreementPdfHash: file.currentHash,
        evidence: { create: { mode, orderId, payerId: user.id, serviceId } },
      },
    }));
  if (duty) {
    const lock = await prisma.stampDuty.updateMany({
      where: {
        id: duty.id,
        remitaRrr: null,
        OR: [
          { status: 'payment_failed' },
          { status: 'pending', updatedAt: { lt: new Date(Date.now() - 60000) } },
        ],
      },
      data: { status: 'pending' },
    });
    if (!lock.count) throw new SigningError('An order is being created. Refresh shortly.', 409);
  }
  try {
    const { rrr } = await initiateStampDutyPayment({
      agreementId: id,
      orderId,
      amount,
      serviceTypeId: serviceId,
      payerName: payer.name,
      payerEmail: payer.email,
      payerPhone: payer.phone,
      propertyAddress: quote.propertyAddress,
      landlordName: quote.agreement.landlord.fullName,
      tenantName: quote.agreement.tenant.fullName,
      annualRent,
    });
    await prisma.stampDuty.update({
      where: { id: record.id, remitaRrr: null, status: 'pending' },
      data: { status: 'payment_pending', remitaRrr: rrr, evidence: { update: { rrr } } },
    });
  } catch (error) {
    await prisma.stampDuty.updateMany({
      where: { id: record.id, status: 'pending', remitaRrr: null },
      data: { status: 'payment_failed' },
    });
    throw error;
  }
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
  if (
    !e ||
    !duty.paidAt ||
    duty.status !== 'paid' ||
    !e.rrr ||
    e.rrr !== duty.remitaRrr ||
    !duty.authority ||
    e.mode !== paymentMode()
  )
    throw new SigningError('A verified payment is required.', 409);
  if (e.mode === 'live' && !review) return;
  if (review && e.mode !== 'live')
    throw new SigningError('Only live payments accept official certificates.');
  const signed = await checkedFile(duty);
  const number = review?.number ?? 'SAMPLE-' + e.rrr;
  const certificate = review?.pdf ?? (await sampleCertificate(number));
  const certificateHash = sha256Hex(certificate);
  const proof = proofKey({ ...duty, certificateNumber: number, certificateHash }, e.mode);
  const pdf = await stampedPdf(signed, certificate, {
    proof,
    mode: e.mode,
    number,
    amount: Number(duty.amount),
    rrr: e.rrr,
    paidAt: duty.paidAt,
    authority: duty.authority,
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
  const { e, issue: problem } = await context(id, user);
  if (problem || !rrr || rrr !== e?.rrr)
    throw new SigningError('Check the payment reference.', 409);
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
    !e.rrr ||
    e.rrr !== d.remitaRrr ||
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
  return { bytes: (certificate ? e.certificate : e.stampedPdf)!, sample: e.mode !== 'live' };
}
