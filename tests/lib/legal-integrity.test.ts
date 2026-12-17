import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  computeAgreementIntegrityChain,
  computeDocumentVersionChainHash,
  computeEvidenceCustodyHash,
  computeEvidenceExhibitHash,
  computeEvidenceSealHash,
  hashCanonical,
  sha256Hex,
} from '@/lib/legal-hash';

const mocks = vi.hoisted(() => ({ agreementFindUnique: vi.fn() }));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    agreement: { findUnique: mocks.agreementFindUnique },
  },
}));

import { verifyAgreementIntegrity } from '@/lib/agreement-integrity';
import { verifyEvidencePack } from '@/lib/evidence-pack-integrity';

type EvidencePackRecord = Parameters<typeof verifyEvidencePack>[0];

const finalizedAt = new Date('2026-12-17T10:00:00.000Z');
const originalPdf = Buffer.from('original-pdf');

function agreementRecord(current: Buffer, currentHash: string) {
  const pdfContentHash = sha256Hex(originalPdf);
  return {
    id: 'agreement-1',
    status: 'fully_signed',
    finalizedAt,
    lockStatus: 'immutable',
    pdfContentHash,
    integrityChainHash: computeAgreementIntegrityChain([], pdfContentHash, finalizedAt),
    signingFile: {
      originalHash: pdfContentHash,
      current,
      currentHash,
    },
    signatures: [],
  };
}

function evidencePack(): EvidencePackRecord {
  const exhibit = {
    id: 'exhibit-1',
    exhibitNumber: 'EX-1',
    category: 'agreement',
    title: 'Lease agreement',
    description: null,
    url: 'https://example.test/lease.pdf',
    sourceRecordId: 'agreement-1',
    sourceTable: 'agreements',
    contentHash: 'sha256:pdf',
    sortOrder: 0,
  };
  const sealHash = computeEvidenceSealHash({
    packId: 'pack-1',
    exhibitHashes: [computeEvidenceExhibitHash(exhibit)],
    custodyHead: null,
    exhibitPrefix: 'EX',
  });
  const createdAt = new Date('2026-12-17T10:01:00.000Z');
  const custodyEntry = {
    id: 'custody-1',
    action: 'sealed',
    actorId: 'admin-1',
    exhibitRef: null,
    note: null,
    createdAt,
    stateHash: sealHash,
  };
  return {
    id: 'pack-1',
    status: 'sealed',
    exhibitPrefix: 'EX',
    sealHash,
    chainHash: computeEvidenceCustodyHash({
      packId: 'pack-1',
      action: custodyEntry.action,
      actorId: custodyEntry.actorId,
      exhibitRef: custodyEntry.exhibitRef,
      note: custodyEntry.note,
      createdAt,
      previousHash: null,
      stateHash: sealHash,
    }),
    exhibits: [exhibit],
    custodyEntries: [custodyEntry],
  } as unknown as EvidencePackRecord;
}

beforeEach(() => vi.clearAllMocks());

describe('legal integrity verification', () => {
  it('changes the document chain when any version digest changes', () => {
    const at = new Date('2026-12-15T12:00:00.000Z');
    const first = computeDocumentVersionChainHash(null, sha256Hex('original'), at);
    const second = computeDocumentVersionChainHash(first, sha256Hex('signed'), new Date(at.getTime() + 1000));
    const tampered = computeDocumentVersionChainHash(first, sha256Hex('tampered'), new Date(at.getTime() + 1000));
    expect(second).not.toBe(tampered);
  });

  it('detects exhibit and custody tampering after sealing', () => {
    const pack = evidencePack();
    expect(verifyEvidencePack({
      ...pack,
      exhibits: [{ ...pack.exhibits[0], title: 'Altered agreement' }],
    })).toMatchObject({ verified: false });
    expect(verifyEvidencePack({
      ...pack,
      custodyEntries: [{ ...pack.custodyEntries[0], stateHash: hashCanonical('altered') }],
    })).toMatchObject({ verified: false });
  });

  it('detects tampered finalized PDF bytes', async () => {
    mocks.agreementFindUnique.mockResolvedValue(
      agreementRecord(Buffer.from('tampered-pdf'), sha256Hex(originalPdf)),
    );

    await expect(verifyAgreementIntegrity('agreement-1')).resolves.toMatchObject({
      verified: false,
      reason: 'Signing file bytes do not match currentHash',
    });
  });

  it('accepts a finalized agreement whose PDF chain is intact', async () => {
    const hash = sha256Hex(originalPdf);
    mocks.agreementFindUnique.mockResolvedValue(agreementRecord(originalPdf, hash));

    await expect(verifyAgreementIntegrity('agreement-1')).resolves.toMatchObject({
      verified: true,
      agreementId: 'agreement-1',
      lockStatus: 'immutable',
    });
  });

  it('verifies an evidence export and detects an exhibit mutation', () => {
    const pack = evidencePack();
    expect(verifyEvidencePack(pack)).toMatchObject({ verified: true, packId: 'pack-1' });

    const tampered = {
      ...pack,
      exhibits: [{ ...pack.exhibits[0], title: 'Tampered lease agreement' }],
    };
    expect(verifyEvidencePack(tampered)).toMatchObject({
      verified: false,
      reason: 'Seal hash mismatch',
    });
  });
});
