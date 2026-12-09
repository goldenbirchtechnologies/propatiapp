/** Rates in the First Schedule of the 2024 Deduction of Tax at Source Regulations. */
export type WhtCategory =
  | 'dividend_interest' | 'royalty' | 'rent_hire_lease' | 'professional_management'
  | 'goods_non_manufacturer' | 'telecom_colocation' | 'general_services'
  | 'major_construction' | 'other_construction' | 'brokerage' | 'directors_fees';
export type RecipientKind = 'corporate' | 'non_corporate';
export type Residency = 'resident' | 'non_resident';
export type VatBreakdown =
  | { mode: 'none' }
  | { mode: 'stated'; vatKobo: bigint }
  | { mode: 'inclusive'; rateBasisPoints: number };

export class WhtRuleError extends Error {}

type RateRow = readonly [number | null, number | null, number | null, number | null];
const RATES_2024: Record<WhtCategory, RateRow> = {
  dividend_interest: [10, 10, 10, 10],
  royalty: [10, 10, 5, 5],
  rent_hire_lease: [10, 10, 10, 10],
  professional_management: [5, 10, 5, 10],
  goods_non_manufacturer: [2, null, 2, null],
  telecom_colocation: [2, 5, 2, 5],
  general_services: [2, 5, 2, 5],
  major_construction: [2, 5, 2, 5],
  other_construction: [5, 10, 5, 10],
  brokerage: [5, 10, 5, 10],
  directors_fees: [null, null, 15, 20],
};
const PASSIVE = new Set<WhtCategory>(['dividend_interest', 'royalty', 'rent_hire_lease']);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function lagosTaxDate(now = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export function ruleVersionFor(date: string): '2024' {
  const parsed = DATE.test(date) ? new Date(`${date}T00:00:00Z`) : null;
  if (!parsed || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date)
    throw new WhtRuleError('A valid tax date is required.');
  if (date < '2025-01-01') throw new WhtRuleError('No approved WHT schedule is configured for this date.');
  // The signed 2026 regulations commence on 1 January 2027. Their full
  // gazetted rate schedule must be reviewed before a 2027 payment is settled.
  if (date >= '2027-01-01') throw new WhtRuleError('The 2027 WHT schedule has not been approved in this system.');
  return '2024';
}

export function invoiceTaxBase(input: { totalKobo: bigint; reimbursementsKobo: bigint; vat: VatBreakdown }) {
  const { totalKobo, reimbursementsKobo, vat } = input;
  if (totalKobo <= BigInt(0) || reimbursementsKobo < BigInt(0) || reimbursementsKobo >= totalKobo)
    throw new WhtRuleError('Invoice and documented reimbursement amounts are invalid.');
  const chargeKobo = totalKobo - reimbursementsKobo;
  let vatKobo = BigInt(0);
  if (vat.mode === 'stated') vatKobo = vat.vatKobo;
  if (vat.mode === 'inclusive') {
    if (!Number.isInteger(vat.rateBasisPoints) || vat.rateBasisPoints < 0 || vat.rateBasisPoints > 10000)
      throw new WhtRuleError('VAT rate is invalid.');
    const denominator = BigInt(10000 + vat.rateBasisPoints);
    const baseKobo = (chargeKobo * BigInt(10000) + denominator / BigInt(2)) / denominator;
    vatKobo = chargeKobo - baseKobo;
  }
  if (vatKobo < BigInt(0) || vatKobo >= chargeKobo) throw new WhtRuleError('VAT amount must be below the invoiced charge.');
  return { baseKobo: chargeKobo - vatKobo, vatKobo, reimbursementsKobo };
}

export function resolveWhtRate(input: {
  date: string; category: WhtCategory; recipientKind: RecipientKind; residency: Residency;
  recipientTinValid: boolean; payerRequiredToWithhold: boolean; payerSmallCompany: boolean;
  monthlyTransactionValueKobo: bigint | null; manufacturerOfSuppliedGoods?: boolean;
}) {
  const version = ruleVersionFor(input.date);
  const row = RATES_2024[input.category];
  if (!row) throw new WhtRuleError('Transaction category is not in the approved WHT schedule.');
  const index = (input.recipientKind === 'non_corporate' ? 2 : 0) + (input.residency === 'non_resident' ? 1 : 0);
  const standardRate = row[index];
  if (!input.payerRequiredToWithhold) return { version, standardRate: standardRate ?? 0, ratePercent: 0, exemption: 'payer_not_required' as const };
  if (input.category === 'goods_non_manufacturer' && input.manufacturerOfSuppliedGoods)
    return { version, standardRate: standardRate ?? 0, ratePercent: 0, exemption: 'manufacturer' as const };
  if (standardRate === null) throw new WhtRuleError('The WHT schedule does not specify a rate for this recipient.');
  if (input.payerSmallCompany) {
    if (input.monthlyTransactionValueKobo === null || input.monthlyTransactionValueKobo < BigInt(0))
      throw new WhtRuleError('Verified calendar-month transaction value is required for a small-company payer.');
    if (input.recipientTinValid && input.monthlyTransactionValueKobo <= BigInt(200_000_000))
      return { version, standardRate, ratePercent: 0, exemption: 'small_company' as const };
  }
  const ratePercent = !input.recipientTinValid && !PASSIVE.has(input.category) ? standardRate * 2 : standardRate;
  // The gazette says to double the rate for non-passive income without a TIN;
  // it does not state the proposed 20% cap. Hold exceptional cases for review.
  if (ratePercent > 20) throw new WhtRuleError('Missing-TIN rate above 20% requires legal review.');
  return { version, standardRate, ratePercent, exemption: null };
}

export function whtKobo(baseKobo: bigint, ratePercent: number) {
  if (baseKobo < BigInt(0) || !Number.isInteger(ratePercent) || ratePercent < 0 || ratePercent > 20)
    throw new WhtRuleError('WHT base or rate is invalid.');
  return (baseKobo * BigInt(ratePercent) + BigInt(50)) / BigInt(100);
}
