import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import type { AuthenticatedRequest } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { hasAgentAccessToListing } from '@/lib/agent-access';
import { userManagesListing } from '@/lib/org-scope';
import { sha256Hex } from '@/lib/legal-hash';
import {
  commercialRentTemplate,
  renderAgreementTemplate,
  renderStampDutyEndorsement,
  type AgreementTemplateData,
} from '@/lib/agreement-templates';
import { generatedPdf, preparePdf, convertUpload } from './signing-pdf';
import { type Placement, type SigningField, SigningError } from './signing';
import { findAgreementType, isRecord, stringFrom } from './catalog';
import {
  defaultSignatories,
  getAgreementWorkflow,
  getTemplateVars,
  resolveWorkflowStatus,
  statusNeedsSignature,
  type AgreementSignatory,
} from './workflow';

const person = { select: { id: true, fullName: true, email: true, phone: true } };
export async function signingContext(id: string, user: AuthenticatedRequest['user']) {
  const a = await prisma.agreement.findUnique({
    where: { id },
    include: {
      landlord: person,
      tenant: person,
      agent: person,
      listing: {
        select: {
          title: true,
          address: true,
          area: true,
          state: true,
          listingType: true,
          ownerId: true,
        },
      },
      signatures: { orderBy: { signedAt: 'asc' } },
      stampDuty: true,
    },
  });
  if (!a) throw new SigningError('Agreement not found.', 404);
  const vars = getTemplateVars(a.templateVars);
  const workflow = getAgreementWorkflow(vars);
  workflow.status = resolveWorkflowStatus(a);
  const type = findAgreementType(stringFrom(vars.agreementTypeId));
  const primary = defaultSignatories({
    owner: a.landlord,
    client: a.tenant,
    roles:
      type?.signatureRoles.slice(0, 2) ??
      (a.type === 'sale'
        ? ['Seller', 'Buyer']
        : a.type === 'short_let'
          ? ['Host', 'Guest']
          : ['Landlord', 'Tenant']),
  });
  if (!workflow.signatories.length) workflow.signatories = primary;
  const signers = workflow.signatories;
  if (signers[0]?.id !== a.landlordId || signers[1]?.id !== a.tenantId)
    throw new SigningError('The signers do not match the parties on this agreement.', 409);
  const admin = user.role === 'admin',
    owner = a.landlordId === user.id;
  const manager =
    user.role === 'estate_manager' && (await userManagesListing(user.id, a.listingId));
  const manages = owner || admin || manager || a.agentId === user.id;
  const index = signers.findIndex((s) => s.id === user.id);
  const issued =
    statusNeedsSignature(workflow.status) &&
    ['pending_tenant', 'pending_landlord', 'landlord_signed', 'tenant_signed'].includes(a.status);
  const complete =
    (!!a.finalizedAt && ['fully_signed', 'expired', 'terminated'].includes(a.status)) ||
    a.status === 'fully_signed';
  const extra = index >= 2 && (issued || complete) && signers[index].status !== 'not_invited';
  if (
    !manages &&
    a.tenantId !== user.id &&
    !extra &&
    !(
      user.role === 'agent' &&
      (await hasAgentAccessToListing(user.id, a.listingId, 'view_agreements', 'manage_tenancy'))
    )
  )
    throw new SigningError('You do not have access to this agreement.', 403);
  if (!manages && !issued && !complete && user.role === 'tenant')
    throw new SigningError('This agreement has not been issued for signature yet.', 403);
  for (const s of signers) {
    const existing = a.signatures.find((r) => r.signerId === s.id);
    if (existing) {
      s.status = 'signed';
      s.signedAt = existing.signedAt.toISOString();
    } else if (s.status === 'signed' && !complete)
      throw new SigningError('A signature record is missing. Request a new agreement.', 409);
    else if (
      issued &&
      s.status === 'not_invited' &&
      (!isRecord(vars.workflow) || !Array.isArray(vars.workflow.signatories))
    )
      s.status = 'invited';
  }
  const canSign =
    issued &&
    a.lockStatus === 'mutable' &&
    !a.finalizedAt &&
    index >= 0 &&
    ['invited', 'viewed'].includes(signers[index].status) &&
    (workflow.signatureMode === 'parallel' ||
      signers.slice(0, index).every((s) => s.status === 'signed'));
  const actions: string[] = [];
  const draft =
    a.status === 'draft' && !a.finalizedAt && a.lockStatus === 'mutable' && !a.signatures.length;
  const canConfigure = draft && manages && ['draft', 'extraction_review'].includes(workflow.status);
  if (canConfigure) actions.push('submit_review');
  if (
    draft &&
    manages &&
    workflow.status.startsWith('pending_') &&
    user.role !== 'agent' &&
    (admin ||
      (workflow.approvalRoute !== 'legal' &&
        (workflow.approvalRoute !== 'owner' || a.listing.ownerId === user.id)))
  )
    actions.push('approve');
  if (draft && manages && workflow.status === 'approved') actions.push('issue');
  if (issued && manages) actions.push('send_reminder');
  return { a, vars, workflow, signers, index, canSign, complete, canConfigure, actions };
}
type Context = Awaited<ReturnType<typeof signingContext>>;

export async function resolveSigners(people: AgreementSignatory[], requiredRoles: string[] = []) {
  if (people.length < 2 || people.length > 8 || !people[0].id || !people[1].id)
    throw new SigningError('Choose two principal parties and up to six additional signers.');
  const result = people.slice(0, 2);
  for (const p of people.slice(2)) {
    if (!p.email) throw new SigningError('Enter the account email for each additional signer.');
    const account = await prisma.user.findFirst({
      where: {
        email: { equals: p.email.trim(), mode: 'insensitive' },
        isActive: true,
        isBanned: false,
      },
      select: { id: true, fullName: true, email: true },
    });
    if (!account)
      throw new SigningError(
        'Each additional signer needs an active PropatiBox account. Check their email.'
      );
    result.push({
      ...p,
      id: account.id,
      name: account.fullName,
      email: account.email,
      order: result.length + 1,
      status: 'not_invited',
    });
  }
  if (new Set(result.map((s) => s.id)).size !== result.length)
    throw new SigningError('Each signer must have a different account.');
  if (
    requiredRoles
      .slice(2)
      .some((role) => !result.slice(2).some((p) => p.role.toLowerCase() === role.toLowerCase()))
  )
    throw new SigningError(
      'Add the required ' + requiredRoles.slice(2).join(', ') + ' before submitting.'
    );
  return result;
}

export async function ownedUpload(id: string | undefined, userId: string) {
  const doc = id
    ? await prisma.document.findFirst({
        where: { id, uploadedById: userId, type: 'agreement' },
        select: { id: true, url: true, name: true },
      })
    : null;
  if (!doc) throw new SigningError('Select an agreement uploaded by your account.');
  return doc;
}

export async function cloudFile(value: string) {
  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  if (!cloud || !value.startsWith('https://res.cloudinary.com/' + cloud + '/raw/upload/'))
    throw new SigningError('The original file is unavailable. Re-upload it before signing.', 422);
  const res = await fetch(value, {
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    cache: 'no-store',
  });
  if (!res.ok) throw new SigningError('Cannot retrieve the original document.', 422);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length > 20 * 1024 * 1024) throw new SigningError('Document exceeds 20 MB.');
  return bytes;
}

const escape = (v: unknown) =>
  String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
const date = (d: Date | null) => d?.toISOString().slice(0, 10) ?? 'N/A';
const amount = (v: unknown) => Number(v ?? 0).toLocaleString('en-NG', { maximumFractionDigits: 2 });

async function sourcePdf({ a, vars, workflow, signers }: Context) {
  if (vars.creationMethod === 'upload' || isRecord(vars.sourceDocument)) {
    const ref = getTemplateVars(vars.sourceDocument);
    const author = workflow.timeline.find(
      (e) => e.action === 'uploaded' || e.action === 'created'
    )?.actorId;
    const doc = await prisma.document.findFirst({
      where: {
        id: stringFrom(ref.id),
        type: 'agreement',
        uploadedById: {
          in: [stringFrom(vars.sourceUploaderId) || author || a.landlordId].filter(
            (v): v is string => !!v
          ),
        },
      },
      include: { agreementUpload: true },
    });
    if (!doc)
      throw new SigningError('The original upload could not be verified. Upload it again.', 422);
    if (doc.agreementUpload) return doc.agreementUpload.converted ?? doc.agreementUpload.original;
    const original = await cloudFile(doc.url);
    return (
      (await convertUpload(
        new File([new Uint8Array(original)], doc.name, { type: doc.mimeType || '' }),
        original
      )) ?? original
    );
  }
  const type = findAgreementType(stringFrom(vars.agreementTypeId));
  const extra = Object.entries({
    ...getTemplateVars(vars.details),
    ...getTemplateVars(vars.clauses),
  }).filter(([, v]) => stringFrom(v).trim() && v !== a.specialClauses);
  const additions = extra.map(([k, v]) => {
    const label = type?.fields.find((f) => f.id === k)?.label ?? k.replace(/([A-Z])/g, ' $1');
    return label + ' — ' + v;
  });
  const values = {
    ...Object.fromEntries(
      Object.entries(getTemplateVars(vars.details)).map(([k, v]) => [k, stringFrom(v)])
    ),
    stampDuty: undefined,
    agreementId: a.id,
    agreementType: a.type,
    agreementDate: date(a.createdAt),
    riskTier: a.riskTier,
    jurisdictionState: a.jurisdictionState,
    governingStatute: a.governingStatute,
    listingTitle: a.listing.title,
    listingArea: a.listing.area,
    listingState: a.listing.state,
    listingAddress: a.listing.address,
    landlordName: a.landlord.fullName,
    landlordEmail: a.landlord.email,
    landlordPhone: a.landlord.phone || 'N/A',
    tenantName: a.tenant.fullName,
    tenantEmail: a.tenant.email,
    tenantPhone: a.tenant.phone || 'N/A',
    agentName: a.agent?.fullName || 'N/A',
    agentEmail: a.agent?.email || 'N/A',
    startDate: date(a.startDate),
    endDate: date(a.endDate),
    rentAmount: amount(a.rentAmount),
    rentPeriod: a.rentPeriod,
    cautionDeposit: amount(a.cautionDeposit),
    serviceCharge: amount(a.serviceCharge),
    noticePeriodDays: a.noticePeriodDays,
    headTenantVerified: a.headTenantVerified,
    specialClauses: [a.specialClauses, ...additions].filter(Boolean).join('\n'),
  };
  const data = Object.fromEntries(
    Object.entries(values).map(([k, v]) => [k, typeof v === 'string' ? escape(v) : v])
  ) as AgreementTemplateData;
  if (a.stampDuty?.certificateNumber && a.stampDuty.paidAt)
    data.stampDuty = {
      certificateNumber: escape(a.stampDuty.certificateNumber),
      amountPaid: Number(a.stampDuty.amount),
      paidAt: a.stampDuty.paidAt,
    };
  const endorsement = data.stampDuty ? renderStampDutyEndorsement(data.stampDuty) : '';
  if (typeof vars.templateId === 'string' && vars.templateId) {
    const template = await prisma.documentTemplate.findUnique({ where: { id: vars.templateId } });
    if (
      !template?.active ||
      !template.content.trim() ||
      (vars.templateVersion && Number(vars.templateVersion) !== template.version)
    )
      throw new SigningError(
        'The selected template has changed or is unavailable. Select an active version.'
      );
    const content = template.content.replace(/\{\{(\w+)\}\}/g, (_, key) => {
      if (!Object.hasOwn(data, key)) throw new SigningError('Missing template value: ' + key);
      return String(data[key] ?? '');
    });
    const clauses = template.content.includes('{{specialClauses}}') ? '' : data.specialClauses;
    return generatedPdf(
      '<h1>' +
        escape(template.name) +
        '</h1>' +
        content.replace(/\r?\n/g, '<br>') +
        (clauses ? '<h2>Additional terms</h2>' + clauses.replaceAll('\n', '<br>') : '') +
        endorsement
    );
  }
  // Several distinct forms share a base type for storage. Never substitute the
  // terms of a full lease or sale for a handover, mandate or amendment.
  if (
    type &&
    ![
      'tenancy_agreement',
      'residential_lease',
      'shortlet_booking',
      'shortlet_accommodation',
      'property_sale',
      'property_purchase',
    ].includes(type.id)
  ) {
    const title = stringFrom(vars.agreementTitle);
    const core: Record<string, unknown> = {
      rentAmount: '₦' + data.rentAmount,
      purchasePrice: '₦' + data.rentAmount,
      nightlyRate: '₦' + data.rentAmount,
      rentPeriod: data.rentPeriod,
      securityDeposit: '₦' + data.cautionDeposit,
      damageDeposit: '₦' + data.cautionDeposit,
      serviceCharge: '₦' + data.serviceCharge,
      commencementDate: data.startDate,
      expirationDate: data.endDate,
      noticePeriodDays: data.noticePeriodDays,
      bookingReference: escape(vars.bookingId),
    };
    const terms =
      type.fields
        .filter((f) => core[f.id] && !extra.some(([k]) => k === f.id))
        .map((f) => '<p>' + escape(f.label) + ' — ' + core[f.id] + '</p>')
        .join('') + data.specialClauses.replaceAll('\n', '<br>');
    const parties = signers
      .map((s) => '<p>' + escape(s.role) + ' — ' + escape(s.name) + '</p>')
      .join('');
    const property = [data.listingTitle, data.listingAddress, data.listingArea, data.listingState]
      .filter(Boolean)
      .join(', ');
    return generatedPdf(
      '<h1>' +
        escape(type.label) +
        '</h1>' +
        (title && title !== type.label ? '<p>' + escape(title) + '</p>' : '') +
        '<p>' +
        data.agreementDate +
        ' · ' +
        data.agreementId +
        '</p>' +
        '<h2>Property</h2><p>' +
        property +
        '</p><h2>Parties</h2>' +
        parties +
        '<h2>Details</h2>' +
        terms +
        endorsement
    );
  }
  const html =
    a.listing.listingType === 'commercial' && a.type === 'rental'
      ? commercialRentTemplate(data)
      : renderAgreementTemplate(a.type, data);
  return generatedPdf(html);
}

export async function buildSigningFile(ctx: Context) {
  const { a, vars, signers } = ctx;
  const pdf = await preparePdf(
    await sourcePdf(ctx),
    a.id,
    signers,
    Array.isArray(vars.signaturePositions) ? (vars.signaturePositions as (Placement | null)[]) : []
  );
  const hash = sha256Hex(pdf.bytes);
  return {
    original: pdf.bytes,
    current: pdf.bytes,
    originalHash: hash,
    currentHash: hash,
    fields: pdf.fields as unknown as Prisma.InputJsonValue,
  };
}

// Cache the exact reviewed bytes. Draft changes invalidate the cache in the same
// transaction as the update. Issued agreements can only advance through signing.
export async function signingFile(ctx: Context) {
  const { a } = ctx;
  const where = { agreementId: a.id };
  const select = { current: true, originalHash: true, currentHash: true, fields: true };
  let file = await prisma.agreementSigningFile.findUnique({ where, select });
  if (!file) {
    if (a.signatures.length || ctx.complete)
      throw new SigningError(
        'This older agreement has no stored signature images. Only its original signed copy can be downloaded.',
        409
      );
    const data = await buildSigningFile(ctx);
    file = await prisma.$transaction(async (tx) => {
      const current = await tx.agreement.updateMany({
        where: { id: a.id, updatedAt: a.updatedAt },
        data: { updatedAt: a.updatedAt },
      });
      if (!current.count)
        throw new SigningError('Agreement changed. Refresh and review it again.', 409);
      return tx.agreementSigningFile.upsert({
        where,
        create: { ...where, ...data },
        update: {},
        select,
      });
    });
  }
  if (sha256Hex(file.current) !== file.currentHash)
    throw new SigningError('Document verification failed.', 409);
  return { ...file, fields: file.fields as unknown as SigningField[] };
}
export function signingFailure(error: unknown) {
  if (error instanceof SigningError)
    return NextResponse.json({ error: error.message }, { status: error.status });
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    ['P2025', 'P2034', 'P2002'].includes(error.code)
  )
    return NextResponse.json(
      { error: 'Agreement changed. Refresh before trying again.' },
      { status: 409 }
    );
  console.error('Agreement signing failed', error instanceof Error ? error.name : 'unknown');
  return NextResponse.json(
    { error: 'Could not load or update the agreement. Please retry.' },
    { status: 500 }
  );
}
