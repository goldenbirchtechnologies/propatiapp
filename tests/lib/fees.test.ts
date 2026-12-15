import { describe, it, expect } from 'vitest';
import { computeFees } from '@/lib/fees';

describe('fees', () => {
  it('computes rent fees and agent share', () => {
    const res = computeFees('rent', 1_500_000_00, true, 15_000_000);
    expect(res.platformFee).toBe(5_250_000);
    expect(res.agentCommission).toBe(9_750_000);
    expect(res.payeeAmount).toBe(135_000_000);
  });

  it('returns zero agent commission when no agent', () => {
    const res = computeFees('rent', 1_000_000_00, false);
    expect(res.agentCommission).toBe(0);
  });

  it('keeps subscription fees at zero', () => {
    const res = computeFees('subscription', 5_000_000, true);
    expect(res.platformFee).toBe(0);
    expect(res.agentCommission).toBe(0);
  });

  it('applies 1% platform fee for sale > 20M Naira', () => {
    const res = computeFees('sale', 3_000_000_000, false);
    expect(res.platformFee).toBe(30_000_000);
  });
});
