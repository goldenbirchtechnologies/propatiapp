import { describe, expect, it } from 'vitest';
import {
  calculateMortgage,
  defaultLoan,
  readSharedLoan,
} from '@/app/(public)/mortgage-calculator/mortgage';

describe('mortgage estimate', () => {
  it('keeps the default estimate and counts the down payment once', () => {
    const result = calculateMortgage(defaultLoan);
    expect(result.principal).toBe(40_000_000);
    expect(result.payments).toBe(240);
    expect(Math.round(result.monthly)).toBe(617_325);
    expect(Math.round(result.interest)).toBe(108_157_906);
    expect(Math.round(result.total)).toBe(158_157_906);
  });

  it('limits the deposit when the price drops below it', () => {
    const result = calculateMortgage({ ...defaultLoan, price: 5_000_000 });
    expect(result).toEqual({
      deposit: 5_000_000,
      principal: 0,
      monthly: 0,
      total: 5_000_000,
      interest: 0,
      payments: 0,
    });
  });

  it('pays off a loan with a fractional rate and no deposit', () => {
    const loan = { ...defaultLoan, rate: 9.75, down: 0 };
    const { principal, monthly, payments, total } = calculateMortgage(loan);
    let balance = principal;
    for (let month = 0; month < payments; month++) {
      balance = balance * (1 + loan.rate / 1200) - monthly;
    }
    expect(balance).toBeCloseTo(0, 2);
    expect(total).toBeCloseTo(monthly * payments, 2);
  });
});

describe('shared mortgage links', () => {
  it('accepts precise amounts and fractional interest rates', () => {
    expect(readSharedLoan('#price=45670000&down=4200000&rate=9.75&years=15')).toEqual({
      price: 45_670_000,
      down: 4_200_000,
      rate: 9.75,
      years: 15,
    });
  });

  it.each([
    '#financing-options',
    '#price=3000000&rate=9&years=30',
    '#price=3000000&down=4000000&rate=9&years=30',
    '#price=3000000&down=0&rate=0&years=30',
    '#price=3000000&down=0&rate=9&years=12.5',
    '#price=3000000&down=0&rate=NaN&years=20',
  ])('ignores incomplete or invalid fragments like %s', (hash) => {
    expect(readSharedLoan(hash)).toBeNull();
  });
});
