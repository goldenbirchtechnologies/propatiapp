import { describe, it, expect, vi } from 'vitest';
import {
  assessStampDuty,
  calculateStampDuty,
  leaseTermMonths,
  resolveAuthority,
  paymentMode,
} from '@/lib/stamp-duty';

describe('stamp-duty', () => {
  it('returns 0 for rent at threshold', () => {
    expect(calculateStampDuty(10_000)).toBe(0);
  });

  it('returns min ₦500', () => {
    expect(calculateStampDuty(11_000)).toBe(500);
  });

  it('rounds computed 0.78%', () => {
    expect(calculateStampDuty(100_000)).toBeCloseTo(780);
    expect(calculateStampDuty(500_000)).toBeCloseTo(3900);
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
