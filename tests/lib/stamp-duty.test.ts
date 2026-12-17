import { describe, it, expect, vi } from 'vitest';
import {
  assessStampDuty,
  calculateStampDuty,
  leaseTermMonths,
  resolveAuthority,
  paymentMode,
} from '@/lib/stamp-duty';

describe('stamp-duty', () => {
  it('exempts residential annual value below ₦10m', () => {
    expect(calculateStampDuty(9_999_999)).toBe(0);
  });

  it('charges 0.78% at the ₦10m threshold', () => {
    expect(calculateStampDuty(10_000_000)).toBe(78_000);
  });

  it('charges 0.78% above the residential threshold', () => {
    expect(calculateStampDuty(15_000_000)).toBe(117_000);
  });

  it('uses 3% for a lease above seven years', () => {
    expect(assessStampDuty({ instrument: 'residential_tenancy', annualRent: 15_000_000, leaseTermMonths: 85 }).amount).toBe(450_000);
  });

  it('keeps a sale conveyance at ₦10m exempt', () => {
    expect(assessStampDuty({ instrument: 'sale_conveyance', annualRent: 10_000_000, total: 10_000_000, leaseTermMonths: 1 }).amount).toBe(0);
  });
});

describe('agreement remittance safeguards', () => {
  it('counts the last partial month without adding an extra month on the anniversary', () => {
    const start = new Date('2027-01-01');
    expect(leaseTermMonths(start, new Date('2027-12-31'))).toBe(12);
    expect(leaseTermMonths(start, new Date('2028-01-01'))).toBe(12);
  });
  it('assesses sale and booking totals once', () => {
    expect(
      assessStampDuty({
        instrument: 'sale_conveyance',
        annualRent: 24000000,
        total: 24000000,
        leaseTermMonths: 1,
      }).taxableAmount
    ).toBe(24000000);
    expect(
      assessStampDuty({
        instrument: 'short_let',
        annualRent: 36500000,
        total: 300000,
        leaseTermMonths: 1,
      }).taxableAmount
    ).toBe(300000);
  });
  it('keeps authority services separate and disables mock remittance in production', () => {
    try {
      vi.stubEnv('REMITA_SERVICE_TYPE_ID', 'unrelated');
      vi.stubEnv('REMITA_SERVICE_TYPE_SIRS_OGUN', 'ogun');
      vi.stubEnv('REMITA_SERVICE_TYPE_SIRS_KANO', '');
      expect(resolveAuthority('Lagos').authority).toBe('LIRS');
      expect(resolveAuthority('Ogun').serviceTypeId).toBe('ogun');
      expect(resolveAuthority('Kano').serviceTypeId).toBe('');
      expect(resolveAuthority('Lagos', true).authority).toBe('FIRS');
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('REMITA_MOCK', 'true');
      expect(paymentMode()).toBeNull();
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
