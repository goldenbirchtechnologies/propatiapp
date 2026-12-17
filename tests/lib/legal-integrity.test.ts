import { describe, expect, it } from 'vitest';
import {
  computeDocumentVersionChainHash,
  computeEvidenceCustodyHash,
  computeEvidenceExhibitHash,
  computeEvidenceSealHash,
  hashCanonical,
  sha256Hex,
} from '@/lib/legal-hash';
import { verifyEvidencePack } from '@/lib/evidence-pack-integrity';

describe('legal integrity primitives', () => {
  it('changes the document chain when any version digest changes', () => {
    const at = new Date('2026-12-15T12:00:00.000Z');
    const first = computeDocumentVersionChainHash(null, sha256Hex('original'), at);
    const second = computeDocumentVersionChainHash(first, sha256Hex('signed'), new Date(at.getTime() + 1000));
    const tampered = computeDocumentVersionChainHash(first, sha256Hex('tampered'), new Date(at.getTime() + 1000));
    expect(second).not.toBe(tampered);
  });

  it('detects exhibit and custody tampering after sealing', () => {
    const packId = 'pack-1';
    const createdAt = new Date('2026-12-15T12:00:00.000Z');
    const exhibit = {
      id: 'exhibit-1',
      exhibitNumber: 'EX-001',
      category: 'agreement',
      title: 'Signed agreement',
      description: null,
      url: null,
      sourceRecordId: 'agreement-1',
      sourceTable: 'agreements',
      contentHash: sha256Hex('agreement'),
      sortOrder: 0,
      createdAt,
      createdBy: 'admin-1',
      packId,
    };
    const sealHash = computeEvidenceSealHash({
      packId,
      exhibitHashes: [computeEvidenceExhibitHash(exhibit)],
      custodyHead: null,
      exhibitPrefix: 'EX',
    });
    const chainHash = computeEvidenceCustodyHash({
      packId,
      action: 'sealed',
      actorId: 'admin-1',
      exhibitRef: null,
      note: null,
      createdAt,
      previousHash: null,
      stateHash: sealHash,
    });
    const pack = {
      id: packId,
      status: 'sealed',
      sealHash,
      chainHash,
      exhibitPrefix: 'EX',
      exhibits: [exhibit],
      custodyEntries: [{
        id: 'entry-1', packId, actorId: 'admin-1', actorType: 'user', action: 'sealed',
        stateHash: sealHash, exhibitRef: null, note: null, ipAddress: null, createdAt,
      }],
    };
    expect(verifyEvidencePack(pack as never)).toMatchObject({ verified: true });
    expect(verifyEvidencePack({ ...pack, exhibits: [{ ...exhibit, title: 'Altered agreement' }] } as never)).toMatchObject({ verified: false });
    expect(verifyEvidencePack({ ...pack, custodyEntries: [{ ...pack.custodyEntries[0], stateHash: hashCanonical('altered') }] } as never)).toMatchObject({ verified: false });
  });
});
