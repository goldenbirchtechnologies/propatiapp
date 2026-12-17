import type { StampDutyBasis, StampDutyInstrument } from '@prisma/client';

// ===========================================================================
// STAMP DUTY ASSESSMENT RULES
// ===========================================================================
//
// Deliberately dependency-free — this module is imported by client components
// (app/(public)/compare) as well as by the server-side remittance flow in
// stamp-duty.ts. stamp-duty.ts cannot be imported from the browser: it pulls
// in axios, node:crypto and cloudinary, and cloudinary's `fs` import breaks
// the client bundle outright. Keeping the statutory arithmetic here lets both
// sides share one implementation instead of re-deriving the rate inline.
//
// 2026 product rules for the Nigeria Tax Act 2025 implementation. The
// assessment is intentionally separate from payment: the official assessment
// is created on NRS Rev360, while a supported gateway (including Remita) is
// only used to settle that assessment.
//
// NOTE: envRule() reads process.env, which Next.js only populates on the
// server. In a browser bundle these come through undefined, so a client render
// always uses the statutory defaults. Any figure shown in the UI is therefore
// the default-rate estimate, not a configured override.

export interface StampDutyRule {
  /** Ad valorem rate applied to the taxable amount. */
  rate: number;
  /** What the rate is applied to. */
  basis: StampDutyBasis;
  /** Statutory threshold; the boundary is instrument-specific. */
  threshold: number;
  /** Floor for any payable duty. */
  minimum: number;
  /** Whether the threshold amount itself remains exempt for this instrument. */
  thresholdInclusive?: boolean;
  /** Rate for a lease above seven years. */
  longLeaseRate?: number;
}

const DEFAULT_RULES: Record<StampDutyInstrument, StampDutyRule> = {
  residential_tenancy: {
    rate: 0.0078,
    longLeaseRate: 0.03,
    basis: 'annual_rent',
    threshold: 10_000_000,
    minimum: 500,
  },
  commercial_lease: {
    rate: 0.0078,
    longLeaseRate: 0.03,
    basis: 'annual_rent',
    threshold: 10_000_000,
    minimum: 500,
  },
  short_let: {
    rate: 0.0078,
    basis: 'total_term_consideration',
    threshold: 10_000_000,
    minimum: 500,
  },
  sale_conveyance: {
    rate: 0.015,
    basis: 'total_term_consideration',
    threshold: 10_000_000,
    minimum: 500,
    thresholdInclusive: true,
  },
};

/** Read an env override for a rule field, e.g. STAMP_DUTY_RATE_COMMERCIAL_LEASE. */
function envRule(instrument: StampDutyInstrument): Partial<StampDutyRule> {
  const key = instrument.toUpperCase();
  const rate = process.env[`STAMP_DUTY_RATE_${key}`];
  const threshold = process.env[`STAMP_DUTY_THRESHOLD_${key}`];
  const minimum = process.env[`STAMP_DUTY_MINIMUM_${key}`];
  const basis = process.env[`STAMP_DUTY_BASIS_${key}`];
  const longLeaseRate = process.env[`STAMP_DUTY_LONG_LEASE_RATE_${key}`];
  return {
    ...(rate && Number.isFinite(Number(rate)) ? { rate: Number(rate) } : {}),
    ...(threshold && Number.isFinite(Number(threshold)) ? { threshold: Number(threshold) } : {}),
    ...(minimum && Number.isFinite(Number(minimum)) ? { minimum: Number(minimum) } : {}),
    ...(basis === 'annual_rent' || basis === 'total_term_consideration'
      ? { basis: basis as StampDutyBasis }
      : {}),
    ...(longLeaseRate && Number.isFinite(Number(longLeaseRate))
      ? { longLeaseRate: Number(longLeaseRate) }
      : {}),
  };
}

export function getStampDutyRule(instrument: StampDutyInstrument): StampDutyRule {
  const rule = { ...DEFAULT_RULES[instrument], ...envRule(instrument) };
  const annualMinimumWage = Number(process.env.NATIONAL_MINIMUM_WAGE_ANNUAL_NGN);
  if (Number.isFinite(annualMinimumWage) && annualMinimumWage > 0)
    rule.threshold = Math.max(rule.threshold, annualMinimumWage * 10);
  return rule;
}

export interface StampDutyAssessment {
  instrument: StampDutyInstrument;
  basis: StampDutyBasis;
  rate: number;
  /** The base the rate is applied to. */
  taxableAmount: number;
  /** Duty payable, after threshold and floor. Zero means nothing to remit. */
  amount: number;
  leaseTermMonths: number;
  annualRent: number;
}

/**
 * Assess the duty payable on an agreement.
 *
 * `annualRent` is the yearly rent. When the rule's basis is
 * `total_term_consideration` the taxable amount is annualRent × term in years.
 */
export function assessStampDuty(params: {
  instrument: StampDutyInstrument;
  annualRent: number;
  leaseTermMonths: number;
  total?: number;
}): StampDutyAssessment {
  const rule = getStampDutyRule(params.instrument);
  const annualRent = Math.max(0, params.annualRent);

  const taxableAmount =
    rule.basis === 'annual_rent'
      ? annualRent
      : (params.total ?? Math.round(annualRent * (params.leaseTermMonths / 12) * 100) / 100);

  const rate =
    rule.longLeaseRate &&
    ['residential_tenancy', 'commercial_lease'].includes(params.instrument) &&
    params.leaseTermMonths > 84
      ? rule.longLeaseRate
      : rule.rate;

  const exempt = rule.thresholdInclusive ? taxableAmount <= rule.threshold : taxableAmount < rule.threshold;
  if (exempt) {
    return {
      instrument: params.instrument,
      basis: rule.basis,
      rate,
      taxableAmount,
      amount: 0,
      leaseTermMonths: params.leaseTermMonths,
      annualRent,
    };
  }

  const computed = taxableAmount * rate;
  return {
    instrument: params.instrument,
    basis: rule.basis,
    rate,
    taxableAmount,
    amount: Math.round(Math.max(computed, rule.minimum) * 100) / 100,
    leaseTermMonths: params.leaseTermMonths,
    annualRent,
  };
}

/** Backwards-compatible helper: residential annual-rent assessment. */
export function calculateStampDuty(annualRent: number): number {
  return assessStampDuty({
    instrument: 'residential_tenancy',
    annualRent,
    leaseTermMonths: 12,
  }).amount;
}
