import { findAgreementType } from './catalog';

export interface AgreementExtractionResult {
  mode: 'text' | 'ocr' | 'manual' | 'fallback';
  fields: Record<string, string>;
  confidence: Record<string, number>;
  warnings: string[];
  providerMessage?: string;
}

const FIELD_LABELS: Record<string, string> = {
  title: 'Agreement title',
  agreementType: 'Agreement type',
  reference: 'Agreement reference',
  propertyAddress: 'Property address',
  propertyIdentifier: 'Property identifier',
  landlordName: 'Landlord / property owner',
  tenantName: 'Tenant / renter',
  buyerName: 'Buyer',
  sellerName: 'Seller',
  amount: 'Rent / purchase amount',
  securityDeposit: 'Security deposit',
  agencyFee: 'Agency fee',
  commission: 'Commission',
  paymentTerms: 'Payment terms',
  commencementDate: 'Commencement date',
  expirationDate: 'Expiration date',
  renewalTerms: 'Renewal conditions',
  terminationTerms: 'Termination conditions',
  specialClauses: 'Special clauses',
  signatories: 'Signatories',
};

function firstMatch(text: string, patterns: RegExp[]) {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1]?.trim()) return match[1].trim();
  }
  return '';
}

function normalizeDate(value: string) {
  if (!value) return '';
  const parts = value.trim().match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (parts) {
    const iso = parts[3] + '-' + parts[2].padStart(2, '0') + '-' + parts[1].padStart(2, '0');
    const d = new Date(iso);
    return Number.isFinite(d.getTime()) && d.toISOString().startsWith(iso) ? iso : '';
  }
  if (/^\d{1,2}[./-]/.test(value)) return '';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toISOString().slice(0, 10);
}

function inferAgreementType(text: string) {
  const candidates: Array<[string, RegExp]> = [
    ['shortlet_booking', /short[- ]?let|holiday let|guest stay/i],
    ['property_management', /property management agreement/i],
    ['agency_agreement', /agency agreement/i],
    ['property_sale', /property (sale|purchase) agreement|sale of (land|property)/i],
    ['tenancy_agreement', /tenancy agreement|residential lease/i],
    ['guarantor_agreement', /guarantor agreement/i],
    ['property_inventory', /inventory report/i],
    ['property_inspection', /inspection report/i],
    ['key_handover', /key handover/i],
  ];
  return candidates.find(([, pattern]) => pattern.test(text))?.[0] ?? '';
}

function extractFieldsFromText(text: string, fileName: string): AgreementExtractionResult {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const typeId = inferAgreementType(text);
  const type = findAgreementType(typeId);
  const title =
    firstMatch(text, [
      /(?:agreement title|title)\s*[:-]\s*([^\n]+)/i,
      /^([A-Z][A-Z \-/&]{8,80})$/m,
    ]) ||
    lines[0] ||
    fileName.replace(/\.(pdf|docx?|PDF|DOCX?)$/i, '').replace(/[_-]+/g, ' ');
  const reference = firstMatch(text, [
    /(?:agreement|document|booking|reservation)\s+(?:reference|ref(?:erence)?|no\.?)\s*[:-]\s*([A-Z0-9/-]+)/i,
    /\b((?:AGR|SL|BK|REF)[-_/][A-Z0-9-]{4,})\b/i,
  ]);
  const propertyAddress = firstMatch(text, [
    /(?:property address|premises|property located at|address of property)\s*[:-]\s*([^\n]+)/i,
    /(?:property|premises)\s*[:-]\s*([^\n]+)/i,
  ]);
  const landlordName = firstMatch(text, [
    /(?:landlord|property owner|host|seller)\s*(?:name)?\s*[:-]\s*([^\n]+)/i,
  ]);
  const tenantName = firstMatch(text, [
    /(?:tenant|renter|guest|buyer)\s*(?:name)?\s*[:-]\s*([^\n]+)/i,
  ]);
  const amount = firstMatch(text, [
    /(?:annual rent|monthly rent|quarterly rent|nightly rate|rent amount|purchase price|sale price|consideration)\s*[:-]?\s*(?:₦|NGN|N)?\s*([\d,]+(?:\.\d{1,2})?)/i,
    /(?:₦|NGN)\s*([\d,]+(?:\.\d{1,2})?)/i,
  ]).replace(/,/g, '');
  const securityDeposit = firstMatch(text, [
    /(?:security|caution|damage)\s+deposit\s*[:-]?\s*(?:₦|NGN|N)?\s*([\d,]+(?:\.\d{1,2})?)/i,
  ]).replace(/,/g, '');
  const agencyFee = firstMatch(text, [
    /(?:agency|agent(?:cy)?)\s+fee\s*[:-]?\s*(?:₦|NGN|N)?\s*([\d,]+(?:\.\d{1,2})?)/i,
  ]).replace(/,/g, '');
  const commission = firstMatch(text, [
    /commission\s*[:-]?\s*(?:₦|NGN|N)?\s*([\d,]+(?:\.\d{1,2})?)/i,
  ]).replace(/,/g, '');
  const dateMatches = [
    ...text.matchAll(
      new RegExp(
        String.raw`\b(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}|\d{4}-\d{2}-\d{2}|(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+\d{4})\b`,
        'gi'
      )
    ),
  ]
    .map((match) => normalizeDate(match[1]))
    .filter(Boolean);
  const commencementDate =
    firstMatch(text, [
      /(?:commencement|start|effective|check-in)\s*(?:date)?\s*[:-]\s*([^\n]+)/i,
    ]) ||
    dateMatches[0] ||
    '';
  const expirationDate =
    firstMatch(text, [
      /(?:expiration|expiry|end|termination|check-out)\s*(?:date)?\s*[:-]\s*([^\n]+)/i,
    ]) ||
    dateMatches[1] ||
    '';
  const paymentTerms = firstMatch(text, [
    /payment terms\s*[:-]\s*([^\n]+)/i,
    /(paid\s+(?:monthly|quarterly|annually)[^\n.]*)/i,
  ]);
  const renewalTerms = firstMatch(text, [/renewal(?: terms| conditions)?\s*[:-]\s*([^\n]+)/i]);
  const terminationTerms = firstMatch(text, [
    /termination(?: terms| conditions)?\s*[:-]\s*([^\n]+)/i,
  ]);
  const specialClauses = firstMatch(text, [
    /(?:special clauses|additional terms)\s*[:-]\s*([\s\S]{1,800})/i,
  ]);
  const signatoryLines = lines
    .filter((line) => /\b(signature|signed by|signatory)\b/i.test(line))
    .slice(0, 6)
    .join('; ');

  const values: Record<string, string> = {
    title,
    agreementType: type?.label ?? '',
    reference,
    propertyAddress,
    landlordName: type?.category === 'sales' ? '' : landlordName,
    tenantName: type?.category === 'sales' ? '' : tenantName,
    sellerName: /seller/i.test(text) ? landlordName : '',
    buyerName: /buyer/i.test(text) ? tenantName : '',
    amount,
    rentPeriod: /monthly rent|paid monthly/i.test(text)
      ? 'monthly'
      : /quarterly rent|paid quarterly/i.test(text)
        ? 'quarterly'
        : /annual rent|paid annually/i.test(text)
          ? 'annually'
          : '',
    securityDeposit,
    agencyFee,
    commission,
    paymentTerms,
    commencementDate: normalizeDate(commencementDate),
    expirationDate: normalizeDate(expirationDate),
    renewalTerms,
    terminationTerms,
    specialClauses,
    signatories: signatoryLines,
  };

  const confidence: Record<string, number> = {};
  const warnings: string[] = [];
  for (const [key, value] of Object.entries(values)) {
    if (!value) {
      confidence[key] = 0;
      continue;
    }
    const fieldLength = value.length;
    confidence[key] = Math.min(0.94, 0.58 + Math.min(fieldLength, 120) / 320);
    if (confidence[key] < 0.72) warnings.push(`Check ${FIELD_LABELS[key] ?? key}.`);
  }
  if (!type) warnings.push('Agreement type was not recognised. Confirm it manually.');
  if (!reference) warnings.push('No agreement reference was found.');
  if (!propertyAddress) warnings.push('Property address was not detected.');

  return {
    mode: 'ocr',
    fields: values,
    confidence,
    warnings,
    providerMessage:
      'Text was extracted for review. OCR is not legal review, document authentication, or signature verification.',
  };
}

async function requestOcrSpace(file: File) {
  const apiKey = process.env.OCR_SPACE_API_KEY;
  if (!apiKey) return null;

  const isPdf = file.type === 'application/pdf';
  const isImage = file.type.startsWith('image/');
  if (!isPdf && !isImage) return null;
  if (file.size > 5 * 1024 * 1024) return null;

  const body = new FormData();
  body.append('apikey', apiKey);
  body.append('language', 'eng');
  body.append('isOverlayRequired', 'false');
  body.append('OCREngine', '2');
  body.append('file', file, file.name);

  const response = await fetch('https://api.ocr.space/parse/image', {
    method: 'POST',
    body,
    signal: AbortSignal.timeout(12000),
    redirect: 'error',
  });
  if (!response.ok) return null;

  const payload = (await response.json()) as {
    IsErroredOnProcessing?: boolean;
    ErrorMessage?: string[] | string;
    ParsedResults?: Array<{ ParsedText?: string }>;
  };
  if (payload.IsErroredOnProcessing) {
    const error = Array.isArray(payload.ErrorMessage)
      ? payload.ErrorMessage.join(' ')
      : payload.ErrorMessage;
    throw new Error(error || 'OCR provider could not process this file.');
  }
  return payload.ParsedResults?.map((result) => result.ParsedText ?? '').join('\n') ?? '';
}

function createFallbackExtraction(file: File): AgreementExtractionResult {
  const title = file.name
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase());
  return {
    mode: 'fallback',
    fields: {
      title,
      agreementType: '',
      reference: '',
      propertyAddress: '',
      landlordName: '',
      tenantName: '',
      amount: '',
      securityDeposit: '',
      paymentTerms: '',
      commencementDate: '',
      expirationDate: '',
      specialClauses: '',
      signatories: '',
    },
    confidence: {
      title: 0.46,
      agreementType: 0,
      reference: 0,
      propertyAddress: 0,
      landlordName: 0,
      tenantName: 0,
      amount: 0,
      securityDeposit: 0,
      paymentTerms: 0,
      commencementDate: 0,
      expirationDate: 0,
      specialClauses: 0,
      signatories: 0,
    },
    warnings: [
      'Automatic extraction was unavailable or found no readable text. Confirm every field against the original document.',
      'OCR never changes the original file.',
    ],
    providerMessage:
      'Manual extraction is required. This preview is not legal review, authentication, or signature verification.',
  };
}

export async function extractAgreementDocument(file: File): Promise<AgreementExtractionResult> {
  if (file.type === 'application/pdf') {
    try {
      const { readUpload } = await import('./read-upload');
      const { text, scanned, partial } = await readUpload(file);
      if (text.trim()) {
        const result = extractFieldsFromText(text, file.name);
        result.mode = scanned ? 'ocr' : 'text';
        result.providerMessage =
          (scanned ? 'Local OCR' : 'Embedded PDF text') +
          ' · Check all suggested values against the original.' +
          (partial ? ' Some pages may not have been read.' : '');
        if (partial)
          result.warnings.unshift(
            'Only the first 15 pages and up to 3 scanned pages are processed.'
          );
        return result;
      }
    } catch {
      /* A failed extraction must never discard the original upload. */
    }
  }
  if (process.env.AGREEMENT_OCR === 'ocr-space') {
    try {
      const text = await requestOcrSpace(file);
      if (text?.trim()) return extractFieldsFromText(text, file.name);
    } catch {
      /* Manual review remains available. */
    }
  }
  return createFallbackExtraction(file);
}
