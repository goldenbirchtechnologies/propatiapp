import crypto from 'crypto';

export type LegalHashable = null | boolean | number | string | LegalHashable[] | { [key: string]: LegalHashable };

export function sha256Hex(input: Buffer | Uint8Array | string): string {
  const hash = crypto.createHash('sha256');
  if (typeof input === 'string') {
    hash.update(input, 'utf8');
  } else {
    hash.update(input);
  }
  return `sha256:${hash.digest('hex')}`;
}

/** Stable JSON encoding for records that form part of a legal evidence hash. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string') {
    return JSON.stringify(value);
  }
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return '{' + Object.keys(record).sort().map((key) => JSON.stringify(key) + ':' + canonicalJson(record[key])).join(',') + '}';
  }
  throw new TypeError('Unsupported value in legal hash input');
}

export function hashCanonical(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

export function computeDocumentVersionChainHash(
  previousChainHash: string | null,
  contentHash: string,
  createdAt: Date,
): string {
  const ts = createdAt.toISOString();
  const input = `${previousChainHash || ''}${contentHash}${ts}`;
  return sha256Hex(input);
}

export function computeAgreementIntegrityChain(
  signatureBindingHashes: string[],
  pdfContentHash: string,
  finalizedAt: Date,
): string {
  let acc = '';
  for (const bindingHash of signatureBindingHashes) {
    acc = sha256Hex(`${acc}${bindingHash}`);
  }
  return sha256Hex(`${acc}${pdfContentHash}${finalizedAt.toISOString()}`);
}

export function computeSignatureBindingHash(
  documentHash: string,
  signerId: string,
  signedAt: Date,
  ipAddress: string | null,
): string {
  return sha256Hex(`${documentHash}${signerId}${signedAt.toISOString()}${ipAddress || ''}`);
}

export function computeStampDutyLinkageHash(
  agreementPdfHash: string,
  certificateHash: string,
  paidAt: Date,
): string {
  return sha256Hex(`${agreementPdfHash}${certificateHash}${paidAt.toISOString()}`);
}

export function computeEvidenceCustodyHash(input: {
  packId: string;
  action: string;
  actorId: string | null;
  exhibitRef: string | null;
  note: string | null;
  createdAt: Date;
  previousHash: string | null;
  stateHash: string;
}): string {
  return hashCanonical({
    packId: input.packId,
    action: input.action,
    actorId: input.actorId,
    exhibitRef: input.exhibitRef,
    note: input.note,
    createdAt: input.createdAt.toISOString(),
    previousHash: input.previousHash,
    stateHash: input.stateHash,
  });
}

export function computeEvidenceExhibitHash(input: {
  id: string;
  exhibitNumber: string;
  category: string;
  title: string;
  description: string | null;
  url: string | null;
  sourceRecordId: string | null;
  sourceTable: string | null;
  contentHash: string | null;
  sortOrder: number;
}): string {
  return hashCanonical({
    id: input.id,
    exhibitNumber: input.exhibitNumber,
    category: input.category,
    title: input.title,
    description: input.description,
    url: input.url,
    sourceRecordId: input.sourceRecordId,
    sourceTable: input.sourceTable,
    contentHash: input.contentHash,
    sortOrder: input.sortOrder,
  });
}

export function computeEvidenceSealHash(input: {
  packId: string;
  exhibitHashes: string[];
  custodyHead: string | null;
  exhibitPrefix: string | null;
}): string {
  return hashCanonical(input);
}
