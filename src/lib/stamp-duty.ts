import {
  connectDemoConfigured,
  ConnectError,
  initiateConnectDuty,
  lookupConnectDuty,
} from './remita/connect';
import { SigningError } from './agreements/signing';
import type {
  AgreementType,
  PayerEntityType,
  RemittingAuthority,
  StampDutyInstrument,
} from '@prisma/client';

import crypto from 'crypto';

// Values shipped in .env.example — treated as "not configured" so a copied
// template never looks like a live remittance channel.
const PLACEHOLDER_VALUES = new Set([
  'your_merchant_id',
  'your_api_key',
  'your_service_type_id',
  'your_webhook_secret',
]);
const isPlaceholder = (v: string | undefined): boolean =>
  !v || v.trim().length === 0 || PLACEHOLDER_VALUES.has(v.trim());

// ===========================================================================
// ASSESSMENT RULES
// ===========================================================================
//
// Nigerian Stamp Duties Act, CAP S8, LFN 2004. The duty on a tenancy or lease
// is ad valorem on the rent, with no duty below the threshold and a floor on
// the payable amount.
//
// Which base applies differs by instrument:
//   • an individual residential tenancy is assessed on ONE YEAR's rent
//   • a corporate/commercial lease is assessed on the rent payable across the
//     whole term, which is materially higher for multi-year leases
//
// Rates and thresholds are configurable per instrument so counsel can adjust
// them without a code change. The defaults live in stamp-duty-rules.ts —
// confirm the applicable band for your jurisdiction before going live.

// Keep the calculation shared with client-side estimates.
export { assessStampDuty, calculateStampDuty, getStampDutyRule } from './stamp-duty-rules';
export type { StampDutyAssessment, StampDutyRule } from './stamp-duty-rules';

/**
 * Resolve which instrument a lease falls under.
 *
 * A corporate payer or a commercial listing makes it a commercial lease; a
 * short-let stays a short-let regardless; everything else is a residential
 * tenancy.
 */
export function resolveInstrument(params: {
  agreementType: AgreementType;
  payerType: PayerEntityType;
  listingType?: string | null;
}): StampDutyInstrument {
  if (params.agreementType === 'sale') return 'sale_conveyance';
  if (params.agreementType === 'short_let') return 'short_let';

  const commercialListing = ['commercial', 'office', 'shop', 'warehouse'].includes(
    (params.listingType ?? '').toLowerCase()
  );
  if (params.payerType === 'corporate' || commercialListing) return 'commercial_lease';

  return 'residential_tenancy';
}

/** Whole months between two dates, rounded up. Falls back to 12 when unset. */
export function leaseTermMonths(start: Date | null, end: Date | null): number {
  if (!start || !end) return 12;
  const months =
    (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth();
  return Math.max(1, months + Number(end.getUTCDate() > start.getUTCDate()));
}

// ===========================================================================
// REMITTING AUTHORITY
// ===========================================================================
//
export interface AuthorityConfig {
  authority: RemittingAuthority;
  label: string;
  /** Remita service type id used when initiating payment. */
  serviceTypeId: string;
}

function serviceTypeFor(authority: RemittingAuthority, state?: string): string {
  const byAuthority: Record<RemittingAuthority, string | undefined> = {
    FIRS: process.env.REMITA_SERVICE_TYPE_FIRS,
    LIRS: process.env.REMITA_SERVICE_TYPE_LIRS,
    SIRS: process.env['REMITA_SERVICE_TYPE_SIRS_' + state?.toUpperCase().replace(/\W+/g, '_')],
  };
  const value = byAuthority[authority];
  return isPlaceholder(value) ? '' : (value as string);
}

/** Route an instrument to the authority that collects duty for its state. */
export function resolveAuthority(
  state: string | null | undefined,
  corporate = false
): AuthorityConfig {
  const normalised = (state ?? '').trim().toLowerCase();

  if (corporate)
    return {
      authority: 'FIRS',
      label: 'Nigeria Revenue Service',
      serviceTypeId: serviceTypeFor('FIRS'),
    };
  if (normalised === 'lagos') {
    return {
      authority: 'LIRS',
      label: 'Lagos State Internal Revenue Service (LIRS)',
      serviceTypeId: serviceTypeFor('LIRS'),
    };
  }
  return {
    authority: 'SIRS',
    label: (state || 'State') + ' Internal Revenue Service',
    serviceTypeId: serviceTypeFor('SIRS', normalised),
  };
}

// ===========================================================================
// PAYER IDENTITY
// ===========================================================================
//
// A corporate lease is stamped against the company and its RC number; an
// individual tenancy against the natural person. This is what the certificate
// and the endorsement on the instrument must name.

export interface PayerIdentity {
  type: PayerEntityType;
  name: string;
  rcNumber: string | null;
  email: string;
  phone: string;
}

export function resolvePayerIdentity(params: {
  person: { fullName: string; email: string; phone?: string | null };
  businessProfile?: {
    companyName: string | null;
    rcNumber: string | null;
    verified: boolean;
  } | null;
  agreementType: AgreementType;
  listingType?: string | null;
}): PayerIdentity {
  const commercialListing = ['commercial', 'office', 'shop', 'warehouse'].includes(
    (params.listingType ?? '').toLowerCase()
  );
  const wantsCorporate = params.agreementType === 'sale' || commercialListing;
  const hasCompany =
    params.businessProfile?.verified &&
    !!params.businessProfile.companyName &&
    !!params.businessProfile.rcNumber;

  if (wantsCorporate && hasCompany && params.businessProfile) {
    return {
      type: 'corporate',
      name: params.businessProfile.companyName as string,
      rcNumber: params.businessProfile.rcNumber,
      email: params.person.email,
      phone: params.person.phone ?? '',
    };
  }

  return {
    type: 'individual',
    name: params.person.fullName,
    rcNumber: null,
    email: params.person.email,
    phone: params.person.phone ?? '',
  };
}

// ===========================================================================
// REMITA CLIENT
// ===========================================================================

export interface StampDutyInitiateParams {
  agreementId: string;
  orderId?: string;
  amount: number | import('@prisma/client').Prisma.Decimal;
  payerName: string;
  payerEmail: string;
  payerPhone: string;
  propertyAddress: string;
  tenantName: string;
  landlordName: string;
  annualRent: number;
  /** Remita service type for the collecting authority. */
  serviceTypeId?: string;
  authority?: RemittingAuthority;
  instrument?: StampDutyInstrument;
  payerType?: PayerEntityType;
  payerRcNumber?: string | null;
  taxableAmount?: number;
  leaseTermMonths?: number;
}

export interface StampDutyInitiateResult {
  rrr: string;
  paymentUrl: string;
  amount: number | import('@prisma/client').Prisma.Decimal;
  /** Remita service type the duty was routed to. */
  serviceTypeId?: string;
  /** True only for explicit sandbox orders. */
  mock?: boolean;
}

export type PaymentMode = 'sandbox' | 'demo' | 'connect-demo' | 'live';
export function paymentMode(): PaymentMode | null {
  if (process.env.REMITA_MOCK === 'true')
    return process.env.NODE_ENV === 'production' ? null : 'sandbox';
  if (connectDemoConfigured() && !process.env.REMITA_MERCHANT_ID?.trim()) return 'connect-demo';
  if (isPlaceholder(process.env.REMITA_MERCHANT_ID) || isPlaceholder(process.env.REMITA_API_KEY))
    return null;
  const base = process.env.REMITA_BASE_URL?.replace(/\/+$/, '');
  if (base === 'https://remitademo.net' && process.env.NODE_ENV !== 'production') return 'demo';
  if (base === 'https://login.remita.net' && process.env.REMITA_LIVE_ENABLED === 'true')
    return 'live';
  return null;
}

export function paymentUrl(rrr: string) {
  const mode = paymentMode();
  if (!mode || mode === 'sandbox') return '';
  if (mode === 'connect-demo') return 'https://demo.remita.net/';
  const template = process.env.REMITA_CHECKOUT_URL;
  const host = mode === 'live' ? 'https://login.remita.net' : 'https://remitademo.net';
  if (template?.includes('{rrr}')) {
    try {
      const url = new URL(template.replace('{rrr}', encodeURIComponent(rrr)));
      if (url.origin === host && !url.username && !url.password) return url.href;
    } catch {
      /* Fall back to manual RRR entry on Remita. */
    }
  }
  return mode === 'live' ? 'https://www.remita.net/' : host;
}

function digest(value: string) {
  return crypto.createHash('sha512').update(value).digest('hex');
}
async function remitaRequest(path: string, token: string, payload?: object) {
  const base = process.env.REMITA_BASE_URL!.replace(/\/+$/, '');
  try {
    const response = await fetch(base + '/remita/exapp/api/v1/send/api/echannelsvc/' + path, {
      method: payload ? 'POST' : 'GET',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization:
          'remitaConsumerKey=' + process.env.REMITA_MERCHANT_ID + ',remitaConsumerToken=' + token,
      },
      body: payload ? JSON.stringify(payload) : undefined,
    });
    if (!response.ok) throw new Error();
    const raw = (await response.text()).trim();
    return JSON.parse(raw.replace(/^jsonp\s*\(([\s\S]+)\);?$/, '$1'));
  } catch {
    throw new SigningError(
      'Remita did not confirm this request. Retry with the same reference.',
      502
    );
  }
}

async function connectRequest<T>(operation: () => Promise<T>) {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof ConnectError)
      throw new SigningError(
        error.message,
        ['product', 'mismatch'].includes(error.reason) ? 409 : 502
      );
    throw error;
  }
}

export async function initiateStampDutyPayment(
  params: StampDutyInitiateParams
): Promise<StampDutyInitiateResult> {
  const mode = paymentMode(),
    serviceTypeId = params.serviceTypeId;
  if (!mode || isPlaceholder(serviceTypeId))
    throw new SigningError('Remita is unavailable for this authority.', 503);
  const orderId = params.orderId ?? params.agreementId;
  if (mode === 'sandbox')
    return { rrr: 'TEST-' + orderId, paymentUrl: '', amount: params.amount, mock: true };
  if (mode === 'connect-demo') {
    const rrr = await connectRequest(() =>
      initiateConnectDuty(serviceTypeId!, orderId, Number(params.amount), params)
    );
    return { rrr, amount: params.amount, serviceTypeId, paymentUrl: paymentUrl(rrr) };
  }
  const merchantId = process.env.REMITA_MERCHANT_ID!,
    amount = Number(params.amount).toFixed(2);
  const token = digest(merchantId + serviceTypeId + orderId + amount + process.env.REMITA_API_KEY);
  const data = await remitaRequest('merchant/api/paymentinit', token, {
    merchantId,
    serviceTypeId,
    orderId,
    amount,
    payerName: params.payerName,
    payerEmail: params.payerEmail,
    payerPhone: params.payerPhone,
    description: 'Agreement stamp duty ' + orderId,
  });
  const rrr = String(data?.RRR ?? data?.rrr ?? data?.data?.RRR ?? '');
  if (!/^\d{12}$/.test(rrr) || (data.orderId != null && String(data.orderId) !== orderId))
    throw new SigningError(
      'Remita did not return a valid payment reference. Retry this order or contact support.',
      502
    );
  return { rrr, paymentUrl: paymentUrl(rrr), amount: params.amount, serviceTypeId };
}

export interface StampDutyVerifyResult {
  paid: boolean;
  transactionId?: string;
  amount?: number;
  orderId?: string;
  failed?: boolean;
}

export async function verifyStampDutyPayment(
  rrr: string,
  service?: string
): Promise<StampDutyVerifyResult> {
  const mode = paymentMode();
  if (!mode || mode === 'sandbox' || !/^\d{12}$/.test(rrr))
    throw new SigningError('Remita verification is unavailable.', 503);
  if (mode === 'connect-demo') {
    if (!service)
      throw new SigningError('A saved RemitaConnect biller and product are required.', 409);
    return connectRequest(() => lookupConnectDuty(rrr, service));
  }
  const merchant = process.env.REMITA_MERCHANT_ID!;
  const hash = digest(rrr + process.env.REMITA_API_KEY + merchant);
  const data = await remitaRequest(merchant + '/' + rrr + '/' + hash + '/status.reg', hash);
  const status = String(data?.status ?? data?.statuscode ?? '');
  if (
    !status ||
    String(data?.RRR ?? data?.rrr) !== rrr ||
    (data.merchantId != null && String(data.merchantId) !== merchant) ||
    (data.currency && data.currency !== 'NGN')
  )
    throw new SigningError('Remita returned inconsistent payment details.', 502);
  return {
    paid: ['00', '01'].includes(status),
    failed: ['02', '022', '023'].includes(status),
    amount: Number(data.amount),
    orderId: String(data.orderId ?? ''),
    transactionId: String(data.transactionId || data.paymentId || rrr),
  };
}
