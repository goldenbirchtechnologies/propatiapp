import { describe, expect, it } from 'vitest';
import { invoiceTaxBase, resolveWhtRate, ruleVersionFor, whtKobo } from '@/lib/nigeria-wht';

const rent = {
  date: '2026-12-09', category: 'rent_hire_lease' as const,
  recipientKind: 'non_corporate' as const, residency: 'resident' as const,
  recipientTinValid: true, payerRequiredToWithhold: true, payerSmallCompany: false,
  monthlyTransactionValueKobo: null,
};

describe('Nigeria WHT schedule and invoice base', () => {
  it('uses 10% for rent across recipient classes without doubling for missing TIN', () => {
    for (const recipientKind of ['corporate', 'non_corporate'] as const) {
      for (const residency of ['resident', 'non_resident'] as const) {
        expect(resolveWhtRate({ ...rent, recipientKind, residency, recipientTinValid: false }).ratePercent).toBe(10);
      }
    }
  });

  it('doubles non-passive rates for a missing TIN and rejects unspecified rates', () => {
    expect(resolveWhtRate({ ...rent, category: 'professional_management', recipientTinValid: false, residency: 'non_resident' }).ratePercent).toBe(20);
    expect(resolveWhtRate({ ...rent, category: 'general_services', recipientTinValid: false }).ratePercent).toBe(4);
    expect(() => resolveWhtRate({ ...rent, category: 'goods_non_manufacturer', residency: 'non_resident' })).toThrow(/does not specify/);
    expect(() => resolveWhtRate({ ...rent, category: 'directors_fees', recipientTinValid: false, residency: 'non_resident' })).toThrow(/legal review/);
  });

  it('applies verified small-company and manufacturer exemptions only when their facts qualify', () => {
    expect(resolveWhtRate({ ...rent, payerSmallCompany: true, monthlyTransactionValueKobo: BigInt(200_000_000) }).ratePercent).toBe(0);
    expect(resolveWhtRate({ ...rent, payerSmallCompany: true, monthlyTransactionValueKobo: BigInt(200_000_001) }).ratePercent).toBe(10);
    expect(resolveWhtRate({ ...rent, payerSmallCompany: true, monthlyTransactionValueKobo: BigInt(100_000_000), recipientTinValid: false }).ratePercent).toBe(10);
    expect(() => resolveWhtRate({ ...rent, payerSmallCompany: true })).toThrow(/calendar-month/);
    expect(resolveWhtRate({ ...rent, category: 'goods_non_manufacturer', manufacturerOfSuppliedGoods: true }).ratePercent).toBe(0);
    expect(resolveWhtRate({ ...rent, category: 'goods_non_manufacturer', residency: 'non_resident', manufacturerOfSuppliedGoods: true }).ratePercent).toBe(0);
    expect(resolveWhtRate({ ...rent, payerRequiredToWithhold: false }).ratePercent).toBe(0);
  });

  it('excludes VAT and documented reimbursements from the base with exact kobo rounding', () => {
    expect(invoiceTaxBase({ totalKobo: BigInt(107_500), reimbursementsKobo: BigInt(0), vat: { mode: 'inclusive', rateBasisPoints: 750 } }))
      .toEqual({ baseKobo: BigInt(100_000), vatKobo: BigInt(7_500), reimbursementsKobo: BigInt(0) });
    expect(invoiceTaxBase({ totalKobo: BigInt(117_500), reimbursementsKobo: BigInt(10_000), vat: { mode: 'stated', vatKobo: BigInt(7_500) } }).baseKobo).toBe(BigInt(100_000));
    expect(whtKobo(BigInt(100_005), 10)).toBe(BigInt(10_001));
    expect(() => invoiceTaxBase({ totalKobo: BigInt(100), reimbursementsKobo: BigInt(101), vat: { mode: 'none' } })).toThrow();
  });

  it('holds 2027 settlements until the new gazetted schedule is approved', () => {
    expect(ruleVersionFor('2026-12-31')).toBe('2024');
    expect(() => ruleVersionFor('2027-01-01')).toThrow(/2027 WHT schedule/);
  });
});
