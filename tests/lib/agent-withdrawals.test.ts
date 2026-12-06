import { describe, expect, it } from 'vitest';
import {
  calculateWithdrawalFee,
  type WithdrawalPolicy,
} from '@/lib/withdrawal-policy';

const policy: WithdrawalPolicy = {
  minimumAmount: 500,
  maximumAmount: 5_000_000,
  feeRate: 0.01,
  flatFee: 25,
  feeCap: 2_500,
  currency: 'NGN',
};

describe('calculateWithdrawalFee', () => {
  it('calculates a percentage plus flat fee in exact kobo', () => {
    expect(calculateWithdrawalFee(10_000, policy)).toMatchObject({
      amountKobo: 1_000_000,
      feeKobo: 12_500,
      netKobo: 987_500,
      fee: 125,
      netAmount: 9_875,
    });
  });

  it('caps a withdrawal fee at the configured ceiling', () => {
    expect(calculateWithdrawalFee(1_000_000, policy)).toMatchObject({
      fee: 2_500,
      netAmount: 997_500,
    });
  });

  it('returns the full amount when the configured fee is zero', () => {
    expect(
      calculateWithdrawalFee(8_000, {
        ...policy,
        feeRate: 0,
        flatFee: 0,
        feeCap: 0,
      }),
    ).toMatchObject({
      fee: 0,
      netAmount: 8_000,
    });
  });
});
