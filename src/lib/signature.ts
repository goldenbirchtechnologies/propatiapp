import { computeSignatureBindingHash } from './legal-hash';
import { prisma } from './prisma';
import crypto from 'crypto';

export interface SignatureData {
  agreementId: string;
  signerId: string;
  signerRole: 'landlord' | 'tenant' | 'agent';
  ipAddress: string;
  userAgent: string;
  consentText: string;
}

/**
 * Create a signature record with audit trail
 */
export async function createSignature(data: SignatureData) {
  const { agreementId, signerId, signerRole, ipAddress, userAgent, consentText } = data;

  // Fetch agreement to generate checksum
  const agreement = await prisma.agreement.findUnique({
    where: { id: agreementId },
    select: { id: true, status: true, lockStatus: true, signingFile: { select: { currentHash: true } } },
  });

  if (!agreement) {
    throw new Error('Agreement not found');
  }
  if (agreement.lockStatus !== 'mutable' || agreement.status === 'fully_signed') {
    throw new Error('Agreement is locked for signing');
  }
  if (!agreement.signingFile) {
    throw new Error('Agreement signing file not found');
  }

  // Generate checksum for audit trail
  const signedAt = new Date();
  const documentHash = agreement.signingFile.currentHash;
  const bindingHash = computeSignatureBindingHash(documentHash, signerId, signedAt, ipAddress);
  const checksum = generateAgreementChecksum(agreementId, signerId, signedAt.toISOString());

  // Create signature record
  const signature = await prisma.agreementSignature.create({
    data: {
      agreementId,
      signerId,
      role: signerRole,
      ipAddress,
      userAgent,
      consentText,
      checksum,
      signedAt,
      documentHash,
      bindingHash,
    },
    include: {
      signer: {
        select: {
          id: true,
          fullName: true,
          email: true,
        },
      },
      agreement: {
        select: {
          id: true,
          status: true,
          listing: {
            select: {
              id: true,
              title: true,
            },
          },
        },
      },
    },
  });

  return signature;
}

/**
 * Verify signature integrity by comparing checksum
 */
export async function verifySignature(signatureId: string): Promise<boolean> {
  const signature = await prisma.agreementSignature.findUnique({
    where: { id: signatureId },
    select: {
      agreementId: true,
      signerId: true,
      signedAt: true,
      checksum: true,
      documentHash: true,
      bindingHash: true,
      ipAddress: true,
    },
  });

  if (!signature) {
    return false;
  }

  if (signature.documentHash || signature.bindingHash) {
    return Boolean(
      signature.documentHash &&
      signature.bindingHash ===
        computeSignatureBindingHash(
          signature.documentHash,
          signature.signerId,
          signature.signedAt,
          signature.ipAddress
        )
    );
  }

  // Regenerate checksum and compare
  const expectedChecksum = generateAgreementChecksum(
    signature.agreementId,
    signature.signerId,
    signature.signedAt.toISOString()
  );

  return signature.checksum === expectedChecksum;
}

/**
 * Generate SHA256 hash for agreement checksum
 */
export function generateAgreementChecksum(
  agreementId: string,
  signerId: string,
  timestamp: string
): string {
  const data = `${agreementId}:${signerId}:${timestamp}`;
  return crypto.createHash('sha256').update(data).digest('hex');
}

/**
 * Get all signatures for an agreement
 */
export async function getAgreementSignatures(agreementId: string) {
  return prisma.agreementSignature.findMany({
    where: { agreementId },
    orderBy: { signedAt: 'asc' },
    include: {
      signer: {
        select: {
          id: true,
          fullName: true,
          email: true,
          avatarUrl: true,
        },
      },
    },
  });
}

/**
 * Check if a user has already signed an agreement
 */
export async function hasUserSigned(agreementId: string, userId: string): Promise<boolean> {
  const signature = await prisma.agreementSignature.findFirst({
    where: {
      agreementId,
      signerId: userId,
    },
  });

  return signature !== null;
}

/**
 * Get signature audit trail for an agreement
 */
export async function getSignatureAuditTrail(agreementId: string) {
  const signatures = await prisma.agreementSignature.findMany({
    where: { agreementId },
    orderBy: { signedAt: 'asc' },
    select: {
      id: true,
      role: true,
      signerId: true,
      documentHash: true,
      bindingHash: true,
      ipAddress: true,
      userAgent: true,
      signedAt: true,
      checksum: true,
      signer: {
        select: {
          id: true,
          fullName: true,
          email: true,
        },
      },
    },
  });

  return signatures.map((sig) => ({
    id: sig.id,
    signerName: sig.signer.fullName,
    signerEmail: sig.signer.email,
    role: sig.role,
    signedAt: sig.signedAt,
    ipAddress: sig.ipAddress,
    userAgent: sig.userAgent,
    checksum: sig.checksum,
    verified: sig.documentHash
      ? sig.bindingHash ===
        computeSignatureBindingHash(sig.documentHash, sig.signerId, sig.signedAt, sig.ipAddress)
      : sig.checksum ===
        generateAgreementChecksum(agreementId, sig.signerId, sig.signedAt.toISOString()),
  }));
}
