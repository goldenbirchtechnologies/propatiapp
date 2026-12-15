import { prisma } from '@/lib/prisma';
import { computeAgreementIntegrityChain, computeDocumentVersionChainHash, computeSignatureBindingHash, sha256Hex } from '@/lib/legal-hash';

export async function verifyAgreementIntegrity(agreementId: string) {
  const agreement = await prisma.agreement.findUnique({
    where: { id: agreementId },
    select: {
      id: true,
      status: true,
      finalizedAt: true,
      lockStatus: true,
      pdfContentHash: true,
      integrityChainHash: true,
      signingFile: { select: { originalHash: true, current: true, currentHash: true } },
      signatures: {
        orderBy: [{ signedAt: 'asc' }, { id: 'asc' }],
        select: { id: true, signerId: true, signedAt: true, ipAddress: true, documentHash: true, bindingHash: true, checksum: true },
      },
    },
  });
  if (!agreement) return { verified: false, reason: 'Agreement not found', agreementId };
  if (!agreement.signingFile) return { verified: false, reason: 'Signing file is missing', agreementId };
  if (sha256Hex(agreement.signingFile.current) !== agreement.signingFile.currentHash) {
    return { verified: false, reason: 'Signing file bytes do not match currentHash', agreementId };
  }
  if (agreement.lockStatus === 'immutable' && agreement.pdfContentHash !== agreement.signingFile.currentHash) {
    return { verified: false, reason: 'Final PDF digest does not match stored bytes', agreementId };
  }

  const bindingHashes: string[] = [];
  let expectedDocumentHash = agreement.signingFile.originalHash;
  for (const signature of agreement.signatures) {
    if (!signature.documentHash || signature.documentHash !== expectedDocumentHash) {
      return { verified: false, reason: `Signature ${signature.id} is not bound to the preceding PDF`, agreementId };
    }
    const expectedBinding = computeSignatureBindingHash(
      signature.documentHash,
      signature.signerId,
      signature.signedAt,
      signature.ipAddress,
    );
    if (signature.bindingHash !== expectedBinding) {
      return { verified: false, reason: `Signature ${signature.id} binding hash mismatch`, agreementId };
    }
    bindingHashes.push(signature.bindingHash);
    if (!signature.checksum) {
      return { verified: false, reason: `Signature ${signature.id} has no resulting PDF hash`, agreementId };
    }
    expectedDocumentHash = signature.checksum;
  }
  if (agreement.signatures.length && expectedDocumentHash !== agreement.signingFile.currentHash) {
    return { verified: false, reason: 'Signature sequence does not terminate at current PDF', agreementId };
  }
  if (agreement.lockStatus === 'immutable') {
    if (!agreement.finalizedAt || !agreement.integrityChainHash || !agreement.pdfContentHash) {
      return { verified: false, reason: 'Immutable agreement is missing final integrity fields', agreementId };
    }
    const expectedChain = computeAgreementIntegrityChain(bindingHashes, agreement.pdfContentHash, agreement.finalizedAt);
    if (expectedChain !== agreement.integrityChainHash) {
      return { verified: false, reason: 'Agreement integrity chain mismatch', agreementId };
    }
  }
  return {
    verified: true,
    agreementId,
    status: agreement.status,
    lockStatus: agreement.lockStatus,
    pdfContentHash: agreement.pdfContentHash,
    integrityChainHash: agreement.integrityChainHash,
    signatures: agreement.signatures.map((signature) => ({ id: signature.id, documentHash: signature.documentHash, bindingHash: signature.bindingHash })),
  };
}

export async function verifyDocumentIntegrity(documentId: string) {
  const document = await prisma.document.findUnique({
    where: { id: documentId },
    select: {
      id: true,
      version: true,
      currentVersion: true,
      chainHash: true,
      agreementUpload: { select: { original: true, converted: true } },
      versions: { orderBy: { version: 'asc' } },
    },
  });
  if (!document) return { verified: false, reason: 'Document not found', documentId };
  if (!document.versions.length) return { verified: false, reason: 'Document has no version records', documentId };
  let previous: string | null = null;
  for (const version of document.versions) {
    const expected = computeDocumentVersionChainHash(previous, version.contentHash, version.createdAt);
    if (version.chainHash !== expected) return { verified: false, reason: `Document version ${version.version} chain mismatch`, documentId };
    previous = version.chainHash;
  }
  const current = document.versions.find((version) => version.version === (document.currentVersion ?? document.version));
  if (!current || document.chainHash !== current.chainHash) {
    return { verified: false, reason: 'Document current version pointer mismatch', documentId };
  }
  if (document.agreementUpload) {
    const bytes = document.agreementUpload.converted ?? document.agreementUpload.original;
    if (sha256Hex(bytes) !== current.contentHash) return { verified: false, reason: 'Stored document bytes do not match contentHash', documentId };
  }
  return { verified: true, documentId, currentVersion: current.version, contentHash: current.contentHash, chainHash: document.chainHash };
}

export async function finalizeAgreement(agreementId: string, actorId: string) {
  const agreement = await prisma.agreement.findUnique({
    where: { id: agreementId },
    select: { id: true, status: true, lockStatus: true, signingFile: { select: { current: true, currentHash: true } }, signatures: { orderBy: [{ signedAt: 'asc' }, { id: 'asc' }], select: { bindingHash: true } } },
  });
  if (!agreement) throw new Error('AGREEMENT_NOT_FOUND');
  if (agreement.status !== 'fully_signed' || !agreement.signingFile || !agreement.signatures.length) throw new Error('AGREEMENT_NOT_READY');
  if (agreement.lockStatus !== 'mutable') throw new Error('AGREEMENT_ALREADY_LOCKED');
  const pdfContentHash = sha256Hex(agreement.signingFile.current);
  if (pdfContentHash !== agreement.signingFile.currentHash) throw new Error('SIGNING_FILE_TAMPERED');
  if (agreement.signatures.some((signature) => !signature.bindingHash)) throw new Error('SIGNATURE_BINDING_MISSING');
  const finalizedAt = new Date();
  const integrityChainHash = computeAgreementIntegrityChain(
    agreement.signatures.map((signature) => signature.bindingHash!),
    pdfContentHash,
    finalizedAt,
  );
  const updated = await prisma.agreement.updateMany({
    where: { id: agreement.id, status: 'fully_signed', lockStatus: 'mutable', finalizedAt: null },
    data: { finalizedAt, lockStatus: 'immutable', lockedBy: actorId, pdfContentHash, integrityChainHash, pdfUrl: '/api/agreements/' + agreement.id + '/pdf' },
  });
  if (!updated.count) throw new Error('AGREEMENT_LOCK_CONFLICT');
  return { id: agreement.id, lockStatus: 'immutable' as const, finalizedAt, pdfContentHash, integrityChainHash };
}
