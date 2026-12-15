import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import {
  computeEvidenceCustodyHash,
  computeEvidenceExhibitHash,
  computeEvidenceSealHash,
  hashCanonical,
} from '@/lib/legal-hash';

export class EvidencePackIntegrityError extends Error {
  constructor(message: string, public readonly status = 409) {
    super(message);
    this.name = 'EvidencePackIntegrityError';
  }
}

type PackWithChain = Prisma.EvidencePackGetPayload<{
  include: { exhibits: true; custodyEntries: true };
}>;

function exhibitHashes(pack: PackWithChain): string[] {
  return [...pack.exhibits]
    .sort((a, b) => a.sortOrder - b.sortOrder || a.exhibitNumber.localeCompare(b.exhibitNumber))
    .map((exhibit) =>
      computeEvidenceExhibitHash({
        id: exhibit.id,
        exhibitNumber: exhibit.exhibitNumber,
        category: exhibit.category,
        title: exhibit.title,
        description: exhibit.description,
        url: exhibit.url,
        sourceRecordId: exhibit.sourceRecordId,
        sourceTable: exhibit.sourceTable,
        contentHash: exhibit.contentHash,
        sortOrder: exhibit.sortOrder,
      })
    );
}

function custodyHeadBefore(entries: PackWithChain['custodyEntries'], index: number): string | null {
  return index > 0 ? entries[index - 1].stateHash : null;
}

function orderedCustody(pack: PackWithChain) {
  return [...pack.custodyEntries].sort(
    (a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id)
  );
}

export async function getEvidencePackChain(id: string): Promise<PackWithChain> {
  const pack = await prisma.evidencePack.findUnique({
    where: { id },
    include: { exhibits: true, custodyEntries: true },
  });
  if (!pack) throw new EvidencePackIntegrityError('Evidence pack not found', 404);
  return pack;
}

export async function appendEvidenceCustody(input: {
  packId: string;
  actorId: string | null;
  action: string;
  note?: string | null;
  exhibitRef?: string | null;
  ipAddress?: string | null;
  stateHash?: string;
}) {
  return prisma.$transaction(async (tx) => {
    const pack = await tx.evidencePack.findUnique({
      where: { id: input.packId },
      select: { id: true, chainHash: true, status: true },
    });
    if (!pack) throw new EvidencePackIntegrityError('Evidence pack not found', 404);
    if (pack.status === 'sealed' && input.action !== 'revoked' && input.action !== 'exported') {
      throw new EvidencePackIntegrityError('Sealed evidence packs are append-only; seal or revoke is required.', 409);
    }
    const createdAt = new Date();
    const stateHash = input.stateHash ?? hashCanonical({
      packId: pack.id,
      action: input.action,
      note: input.note ?? null,
      exhibitRef: input.exhibitRef ?? null,
      previousHash: pack.chainHash,
      createdAt: createdAt.toISOString(),
    });
    const chainHash = computeEvidenceCustodyHash({
      packId: pack.id,
      action: input.action,
      actorId: input.actorId,
      exhibitRef: input.exhibitRef ?? null,
      note: input.note ?? null,
      createdAt,
      previousHash: pack.chainHash,
      stateHash,
    });
    const entry = await tx.evidenceCustodyEntry.create({
      data: {
        packId: pack.id,
        actorId: input.actorId,
        action: input.action,
        stateHash,
        exhibitRef: input.exhibitRef ?? null,
        note: input.note ?? null,
        ipAddress: input.ipAddress ?? null,
        createdAt,
      },
    });
    await tx.evidencePack.update({
      where: { id: pack.id },
      data: { chainHash, updatedAt: createdAt },
    });
    return entry;
  });
}

export async function sealEvidencePack(input: {
  packId: string;
  actorId: string;
  ipAddress?: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const pack = await tx.evidencePack.findUnique({
      where: { id: input.packId },
      include: { exhibits: true, custodyEntries: true },
    });
    if (!pack) throw new EvidencePackIntegrityError('Evidence pack not found', 404);
    if (pack.status === 'sealed') throw new EvidencePackIntegrityError('Evidence pack is already sealed');
    if (pack.status === 'revoked') throw new EvidencePackIntegrityError('Revoked evidence packs cannot be resealed');

    const sealHash = computeEvidenceSealHash({
      packId: pack.id,
      exhibitHashes: exhibitHashes(pack),
      custodyHead: pack.chainHash,
      exhibitPrefix: pack.exhibitPrefix,
    });
    const sealedAt = new Date();
    const chainHash = computeEvidenceCustodyHash({
      packId: pack.id,
      action: 'sealed',
      actorId: input.actorId,
      exhibitRef: null,
      note: null,
      createdAt: sealedAt,
      previousHash: pack.chainHash,
      stateHash: sealHash,
    });
    await tx.evidenceCustodyEntry.create({
      data: {
        packId: pack.id,
        actorId: input.actorId,
        action: 'sealed',
        stateHash: sealHash,
        ipAddress: input.ipAddress ?? null,
        createdAt: sealedAt,
      },
    });
    return tx.evidencePack.update({
      where: { id: pack.id },
      data: {
        status: 'sealed',
        sealHash,
        sealedAt,
        sealedBy: input.actorId,
        chainHash,
        exhibitCount: pack.exhibits.length,
        updatedAt: sealedAt,
      },
    });
  });
}

export async function revokeEvidencePack(input: {
  packId: string;
  actorId: string;
  reason: string;
  ipAddress?: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const pack = await tx.evidencePack.findUnique({
      where: { id: input.packId },
      select: { id: true, status: true, chainHash: true, sealHash: true },
    });
    if (!pack) throw new EvidencePackIntegrityError('Evidence pack not found', 404);
    if (pack.status !== 'sealed') throw new EvidencePackIntegrityError('Only sealed evidence packs can be revoked');
    const createdAt = new Date();
    const stateHash = hashCanonical({
      packId: pack.id,
      action: 'revoked',
      previousSealHash: pack.sealHash,
      reason: input.reason,
      createdAt: createdAt.toISOString(),
    });
    const chainHash = computeEvidenceCustodyHash({
      packId: pack.id,
      action: 'revoked',
      actorId: input.actorId,
      exhibitRef: null,
      note: input.reason,
      createdAt,
      previousHash: pack.chainHash,
      stateHash,
    });
    await tx.evidenceCustodyEntry.create({
      data: {
        packId: pack.id,
        actorId: input.actorId,
        action: 'revoked',
        stateHash,
        note: input.reason,
        ipAddress: input.ipAddress ?? null,
        createdAt,
      },
    });
    return tx.evidencePack.update({
      where: { id: pack.id },
      data: { status: 'revoked', chainHash, updatedAt: createdAt },
    });
  });
}

export function verifyEvidencePack(pack: PackWithChain) {
  const entries = orderedCustody(pack);
  let previousHash: string | null = null;
  let computedHead: string | null = null;
  for (const entry of entries) {
    computedHead = computeEvidenceCustodyHash({
      packId: pack.id,
      action: entry.action,
      actorId: entry.actorId,
      exhibitRef: entry.exhibitRef,
      note: entry.note,
      createdAt: entry.createdAt,
      previousHash,
      stateHash: entry.stateHash,
    });
    previousHash = entry.stateHash;
  }
  if (pack.chainHash !== computedHead) {
    return { verified: false, reason: 'Custody head mismatch', packId: pack.id };
  }
  if (pack.status === 'sealed' || pack.status === 'revoked') {
    const sealedIndex = entries.findIndex((entry) => entry.action === 'sealed');
    if (sealedIndex < 0 || !pack.sealHash) return { verified: false, reason: 'Missing seal record', packId: pack.id };
    const expectedSeal = computeEvidenceSealHash({
      packId: pack.id,
      exhibitHashes: exhibitHashes(pack),
      custodyHead: custodyHeadBefore(entries, sealedIndex),
      exhibitPrefix: pack.exhibitPrefix,
    });
    if (expectedSeal !== pack.sealHash || entries[sealedIndex].stateHash !== pack.sealHash) {
      return { verified: false, reason: 'Seal hash mismatch', packId: pack.id };
    }
  }
  return { verified: true, packId: pack.id, sealHash: pack.sealHash, chainHash: pack.chainHash };
}
