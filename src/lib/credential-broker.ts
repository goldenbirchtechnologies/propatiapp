import { KycStatus, Prisma, VerifiedCredentialType } from '@prisma/client';
import crypto from 'crypto';
import { getDojahService } from './dojah';
import { hashSensitiveValue } from './encryption';
import { prisma } from './prisma';

export type CredentialType = 'nin' | 'bvn' | 'tin';

export interface CredentialStatus {
  type: CredentialType;
  status: KycStatus;
  maskedValue?: string | null;
  provider: string;
  providerReference?: string | null;
  verifiedAt?: Date | null;
  expiresAt?: Date | null;
}

/** Masking is for display only. It is never used as a credential. */
export function maskCredential(value?: string | null): string | undefined {
  const trimmed = (value || '').trim();
  if (!trimmed) return undefined;
  if (trimmed.length <= 4) return '*'.repeat(trimmed.length);
  return `${trimmed.slice(0, 2)}${'*'.repeat(Math.max(0, trimmed.length - 4))}${trimmed.slice(-2)}`;
}

export function normalizeCredential(value: string): string {
  return value.trim().replace(/\s+/g, '').toUpperCase();
}

export function credentialHash(value: string): string {
  return hashSensitiveValue(normalizeCredential(value));
}

function asCredentialType(type: CredentialType): VerifiedCredentialType {
  return type as VerifiedCredentialType;
}

function safeMetadata(metadata?: Record<string, unknown>): Prisma.InputJsonValue | undefined {
  if (!metadata) return undefined;
  // Provider payloads must not be copied into the database. Callers may only
  // provide small, explicit metadata values useful for display/audit.
  const allowed: Record<string, string | number | boolean> = {};
  for (const key of ['matchConfidence', 'matchScore', 'source', 'verificationProduct']) {
    const value = metadata[key];
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      allowed[key] = value;
    }
  }
  return allowed as Prisma.InputJsonValue;
}

/**
 * Persist proof of verification without persisting the raw NIN/BVN/TIN.
 * `rawValue` exists only for this call, so it can be hashed and masked.
 */
export async function recordVerifiedCredential(params: {
  userId?: string;
  legalSubjectId?: string;
  type: CredentialType;
  rawValue: string;
  provider?: string;
  providerReference?: string;
  consentAt?: Date;
  verifiedAt?: Date;
  expiresAt?: Date;
  metadata?: Record<string, unknown>;
}): Promise<CredentialStatus> {
  if ((!params.userId && !params.legalSubjectId) || (params.userId && params.legalSubjectId)) {
    throw new Error('A verified credential must belong to exactly one user or legal subject.');
  }

  const normalized = normalizeCredential(params.rawValue);
  if (!normalized) throw new Error('Cannot record an empty verified credential.');

  const where = params.userId
    ? { userId: params.userId, type: asCredentialType(params.type) }
    : { legalSubjectId: params.legalSubjectId, type: asCredentialType(params.type) };
  const existing = await prisma.verifiedCredential.findFirst({ where });
  const data = {
    type: asCredentialType(params.type),
    provider: params.provider || 'dojah',
    providerReference: params.providerReference || null,
    valueHash: credentialHash(normalized),
    maskedValue: maskCredential(normalized) || null,
    status: KycStatus.approved,
    consentAt: params.consentAt || null,
    verifiedAt: params.verifiedAt || new Date(),
    expiresAt: params.expiresAt || null,
    metadata: safeMetadata(params.metadata),
  };

  const credential = existing
    ? await prisma.verifiedCredential.update({ where: { id: existing.id }, data })
    : await prisma.verifiedCredential.create({
        data: {
          ...data,
          userId: params.userId || null,
          legalSubjectId: params.legalSubjectId || null,
        },
      });

  return {
    type: params.type,
    status: credential.status,
    maskedValue: credential.maskedValue,
    provider: credential.provider,
    providerReference: credential.providerReference,
    verifiedAt: credential.verifiedAt,
    expiresAt: credential.expiresAt,
  };
}

export async function getCredentialStatuses(userId: string): Promise<CredentialStatus[]> {
  const rows = await prisma.verifiedCredential.findMany({
    where: { userId },
    select: {
      type: true,
      status: true,
      maskedValue: true,
      provider: true,
      providerReference: true,
      verifiedAt: true,
      expiresAt: true,
    },
    orderBy: { type: 'asc' },
  });
  return rows as CredentialStatus[];
}

export async function hasVerifiedCredential(userId: string, type: CredentialType): Promise<boolean> {
  const row = await prisma.verifiedCredential.findFirst({
    where: { userId, type: asCredentialType(type), status: KycStatus.approved },
    select: { id: true, expiresAt: true },
  });
  return Boolean(row && (!row.expiresAt || row.expiresAt > new Date()));
}

/** Covers an individual payer and a company legal subject owned by that user. */
export async function hasVerifiedCredentialForParty(userId: string, type: CredentialType): Promise<boolean> {
  const row = await prisma.verifiedCredential.findFirst({
    where: {
      type: asCredentialType(type),
      status: KycStatus.approved,
      OR: [
        { userId },
        { legalSubject: { primaryUserId: userId } },
      ],
    },
    select: { id: true, expiresAt: true },
  });
  return Boolean(row && (!row.expiresAt || row.expiresAt > new Date()));
}

export function findCredentialInPayload(value: unknown, type: CredentialType): string | undefined {
  const keys = type === 'bvn'
    ? new Set(['bvn', 'bank_verification_number'])
    : type === 'tin'
      ? new Set(['tin', 'tax_id', 'tax_identification_number', 'taxidentificationnumber'])
      : new Set(['nin', 'national_identification_number']);

  if (!value || typeof value !== 'object') return undefined;
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findCredentialInPayload(item, type);
      if (found) return found;
    }
    return undefined;
  }

  const object = value as Record<string, unknown>;
  for (const [key, item] of Object.entries(object)) {
    const normalizedKey = key.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (keys.has(key.toLowerCase()) || keys.has(normalizedKey)) {
      if (typeof item === 'string' && item.trim()) return item.trim();
      if (item && typeof item === 'object') {
        const nested = item as Record<string, unknown>;
        for (const candidate of ['value', 'number', 'id']) {
          if (typeof nested[candidate] === 'string' && nested[candidate].trim()) return nested[candidate].trim();
        }
      }
    }
  }
  for (const item of Object.values(object)) {
    const found = findCredentialInPayload(item, type);
    if (found) return found;
  }
  return undefined;
}

/**
 * Resolve a provider credential just-in-time for a downstream rail. The raw
 * value is returned to the server caller only and is never written or sent to
 * the browser. This is what lets Paystack retry BVN-dependent setup without
 * asking the Propati user to type their BVN again.
 */
export async function resolveTransientCredential(params: {
  userId: string;
  type: CredentialType;
  suppliedValue?: string;
}): Promise<{ value: string; providerReference?: string }> {
  if (params.suppliedValue?.trim()) {
    return { value: normalizeCredential(params.suppliedValue) };
  }

  const [kyc, verifiedCredential] = await Promise.all([
    prisma.userKyc.findUnique({
      where: { userId: params.userId },
      select: { dojahRef: true },
    }),
    prisma.verifiedCredential.findFirst({
      where: {
        userId: params.userId,
        type: asCredentialType(params.type),
        status: KycStatus.approved,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      orderBy: { verifiedAt: 'desc' },
      select: { providerReference: true },
    }),
  ]);

  const references = Array.from(new Set([verifiedCredential?.providerReference, kyc?.dojahRef].filter(Boolean))) as string[];
  if (!references.length) throw new Error(`No Dojah reference is available for ${params.type.toUpperCase()} retrieval.`);

  for (const reference of references) {
    const details = await getDojahService().getVerificationDetails(reference);
    if (!details.success) continue;
    const value = findCredentialInPayload(details.data, params.type);
    if (value) {
      return { value: normalizeCredential(value), providerReference: reference };
    }
  }

  throw new Error(`The Dojah verification response did not include a ${params.type.toUpperCase()} value.`);
}

/** A deterministic hash useful for payload/audit correlation without data leakage. */
export function payloadHash(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}
