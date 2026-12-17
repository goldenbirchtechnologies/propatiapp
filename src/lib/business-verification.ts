import { BusinessVerificationStatus, Prisma } from '@prisma/client';
import { getDojahService, type DojahBusinessRecord } from './dojah';
import { payloadHash, recordVerifiedCredential } from './credential-broker';
import { prisma } from './prisma';

export type BusinessEntityType = 'business_profile' | 'organisation' | 'legal_subject';

function normalize(value?: string | null): string {
  return (value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function normalizeName(value?: string | null): string {
  return (value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function isInactiveStatus(value?: string): boolean {
  const status = (value || '').toLowerCase();
  return ['inactive', 'dissolved', 'cancelled', 'struck', ' revoked', 'revoked'].some((item) => status.includes(item.trim()));
}

function businessMatch(input: { registrationNumber: string; companyName?: string }, record: DojahBusinessRecord) {
  const registrationMatches = normalize(input.registrationNumber) === normalize(record.registrationNumber);
  const suppliedName = normalizeName(input.companyName);
  const returnedName = normalizeName(record.companyName);
  const nameMatches = !suppliedName || !returnedName || suppliedName === returnedName || suppliedName.includes(returnedName) || returnedName.includes(suppliedName);
  const active = !isInactiveStatus(record.status);
  let score = 0;
  if (registrationMatches) score += 60;
  if (nameMatches) score += 30;
  if (active) score += 10;
  return { registrationMatches, nameMatches, active, score };
}

async function assertBusinessAccess(params: {
  userId: string;
  role: string;
  entityType: BusinessEntityType;
  entityId: string;
}) {
  if (params.role === 'admin') return;

  if (params.entityType === 'business_profile') {
    const entity = await prisma.businessProfile.findFirst({ where: { id: params.entityId, userId: params.userId } });
    if (!entity) throw new Error('BUSINESS_ENTITY_NOT_FOUND');
    return;
  }

  if (params.entityType === 'organisation') {
    const entity = await prisma.organisation.findFirst({
      where: {
        id: params.entityId,
        OR: [
          { ownerId: params.userId },
          { members: { some: { userId: params.userId, status: 'active', role: { in: ['manager', 'accountant'] } } } },
        ],
      },
    });
    if (!entity) throw new Error('BUSINESS_ENTITY_NOT_FOUND');
    return;
  }

  const entity = await prisma.legalSubject.findFirst({
    where: { id: params.entityId, OR: [{ primaryUserId: params.userId }, { members: { some: { userId: params.userId } } }] },
  });
  if (!entity) throw new Error('BUSINESS_ENTITY_NOT_FOUND');
}

async function readBusinessEntity(entityType: BusinessEntityType, entityId: string) {
  if (entityType === 'business_profile') {
    const entity = await prisma.businessProfile.findUnique({ where: { id: entityId }, select: { id: true, cacNumber: true, rcNumber: true, companyName: true, verified: true, verifiedAt: true } });
    if (!entity) throw new Error('BUSINESS_ENTITY_NOT_FOUND');
    return { ...entity, registrationNumber: entity.rcNumber || entity.cacNumber, currentName: entity.companyName };
  }
  if (entityType === 'organisation') {
    const entity = await prisma.organisation.findUnique({ where: { id: entityId }, select: { id: true, cacNumber: true, name: true, verified: true, verifiedAt: true } });
    if (!entity) throw new Error('BUSINESS_ENTITY_NOT_FOUND');
    return { ...entity, registrationNumber: entity.cacNumber || '', currentName: entity.name };
  }
  const entity = await prisma.legalSubject.findUnique({ where: { id: entityId }, select: { id: true, registrationNumber: true, name: true, type: true, status: true } });
  if (!entity) throw new Error('BUSINESS_ENTITY_NOT_FOUND');
  return { ...entity, registrationNumber: entity.registrationNumber || '', currentName: entity.name, verified: entity.status === 'approved', verifiedAt: null };
}

export async function listAccessibleBusinessEntities(userId: string, role: string) {
  if (role === 'admin') {
    const [profiles, organisations, subjects] = await Promise.all([
      prisma.businessProfile.findMany({ take: 100, orderBy: { updatedAt: 'desc' }, select: { id: true, companyName: true, cacNumber: true, rcNumber: true, verified: true, verifiedAt: true } }),
      prisma.organisation.findMany({ take: 100, orderBy: { updatedAt: 'desc' }, select: { id: true, name: true, cacNumber: true, verified: true, verifiedAt: true } }),
      prisma.legalSubject.findMany({ where: { type: 'company' }, take: 100, orderBy: { updatedAt: 'desc' }, select: { id: true, name: true, registrationNumber: true, status: true } }),
    ]);
    return [
      ...profiles.map((entity) => ({ entityType: 'business_profile' as const, entityId: entity.id, name: entity.companyName, registrationNumber: entity.rcNumber || entity.cacNumber, verified: entity.verified, verifiedAt: entity.verifiedAt })),
      ...organisations.map((entity) => ({ entityType: 'organisation' as const, entityId: entity.id, name: entity.name, registrationNumber: entity.cacNumber, verified: entity.verified, verifiedAt: entity.verifiedAt })),
      ...subjects.map((entity) => ({ entityType: 'legal_subject' as const, entityId: entity.id, name: entity.name, registrationNumber: entity.registrationNumber, verified: entity.status === 'approved', verifiedAt: null })),
    ];
  }
  const [profiles, organisations, subjects] = await Promise.all([
    prisma.businessProfile.findMany({ where: { userId }, select: { id: true, companyName: true, cacNumber: true, rcNumber: true, verified: true, verifiedAt: true } }),
    prisma.organisation.findMany({ where: { OR: [{ ownerId: userId }, { members: { some: { userId, status: 'active' } } }] }, select: { id: true, name: true, cacNumber: true, verified: true, verifiedAt: true } }),
    prisma.legalSubject.findMany({ where: { OR: [{ primaryUserId: userId }, { members: { some: { userId } } }], type: 'company' }, select: { id: true, name: true, registrationNumber: true, status: true } }),
  ]);
  return [
    ...profiles.map((entity) => ({ entityType: 'business_profile' as const, entityId: entity.id, name: entity.companyName, registrationNumber: entity.rcNumber || entity.cacNumber, verified: entity.verified, verifiedAt: entity.verifiedAt })),
    ...organisations.map((entity) => ({ entityType: 'organisation' as const, entityId: entity.id, name: entity.name, registrationNumber: entity.cacNumber, verified: entity.verified, verifiedAt: entity.verifiedAt })),
    ...subjects.map((entity) => ({ entityType: 'legal_subject' as const, entityId: entity.id, name: entity.name, registrationNumber: entity.registrationNumber, verified: entity.status === 'approved', verifiedAt: null })),
  ];
}

export async function verifyBusinessWithDojah(params: {
  userId: string;
  role: string;
  entityType: BusinessEntityType;
  entityId: string;
  registrationNumber?: string;
  companyName?: string;
  contactEmail?: string;
  contactPhone?: string;
  address?: string;
}) {
  await assertBusinessAccess(params);
  const entity = await readBusinessEntity(params.entityType, params.entityId);
  const registrationNumber = (params.registrationNumber || entity.registrationNumber || '').trim();
  if (!registrationNumber) throw new Error('CAC_RC_NUMBER_REQUIRED');

  const providerRecord = await getDojahService().lookupCAC(registrationNumber);
  const comparison = businessMatch({ registrationNumber, companyName: params.companyName || entity.currentName || undefined }, providerRecord);
  const approved = comparison.registrationMatches && comparison.nameMatches && comparison.active;
  const status: BusinessVerificationStatus = approved ? 'approved' : 'under_review';
  const providerHash = payloadHash(JSON.stringify(providerRecord.raw || providerRecord));
  const existing = await prisma.businessVerification.findFirst({
    where: { entityType: params.entityType, entityId: params.entityId },
    orderBy: { createdAt: 'desc' },
  });

  const data = {
    entityType: params.entityType,
    entityId: params.entityId,
    status,
    cacNumber: registrationNumber,
    companyName: params.companyName || entity.currentName || null,
    contactEmail: params.contactEmail || null,
    contactPhone: params.contactPhone || null,
    address: params.address || null,
    provider: 'dojah',
    providerReference: providerRecord.referenceId || null,
    providerPayloadHash: providerHash,
    matchScore: comparison.score,
    verifiedCompanyName: providerRecord.companyName || null,
    verifiedStatus: providerRecord.status || null,
    verifiedAddress: providerRecord.address || null,
    reviewedAt: approved ? new Date() : null,
    adminNotes: approved ? 'Automatically matched against Dojah CAC lookup.' : 'Held for manual review because the supplied business details did not fully match.',
  };

  const verification = existing
    ? await prisma.businessVerification.update({ where: { id: existing.id }, data })
    : await prisma.businessVerification.create({ data });

  if (approved) {
    if (params.entityType === 'business_profile') {
      await prisma.businessProfile.update({ where: { id: params.entityId }, data: { verified: true, verifiedAt: new Date() } });
    } else if (params.entityType === 'organisation') {
      await prisma.organisation.update({ where: { id: params.entityId }, data: { verified: true, verifiedAt: new Date() } });
    } else {
      await prisma.legalSubject.update({ where: { id: params.entityId }, data: { status: 'approved' } });
      if (providerRecord.tin) {
        await recordVerifiedCredential({
          legalSubjectId: params.entityId,
          type: 'tin',
          rawValue: providerRecord.tin,
          provider: 'dojah',
          providerReference: providerRecord.referenceId,
          verifiedAt: new Date(),
          metadata: { source: 'dojah_cac_lookup', verificationProduct: 'cac' },
        });
      }
    }
  }

  return {
    id: verification.id,
    status: verification.status,
    matchScore: verification.matchScore,
    companyName: verification.verifiedCompanyName || verification.companyName,
    provider: verification.provider,
    verifiedAt: verification.reviewedAt,
  };
}

export async function getBusinessVerificationStatus(params: { userId: string; role: string; entityType: BusinessEntityType; entityId: string }) {
  await assertBusinessAccess(params);
  const verification = await prisma.businessVerification.findFirst({
    where: { entityType: params.entityType, entityId: params.entityId },
    orderBy: { createdAt: 'desc' },
    select: { id: true, status: true, cacNumber: true, companyName: true, matchScore: true, verifiedCompanyName: true, verifiedStatus: true, reviewedAt: true, createdAt: true },
  });
  return verification;
}
