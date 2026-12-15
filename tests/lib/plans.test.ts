import { describe, it, expect } from 'vitest';
import { currentPlan, periodEnd, price, quote, day } from '@/lib/plans';
import { collectionFees } from '@/lib/collection-fees';
import type { BillingAccount } from '@prisma/client';
const now = new Date('2026-01-01T00:00:00Z');
const account = {
  plan: 'LANDLORD_PRO',
  start: now,
  end: new Date(+now + 30 * day),
  cadence: 'monthly',
  autoRenew: true,
} as BillingAccount;
describe('role plans', () => {
  it('uses the annual discount and clamps calendar boundaries', () => {
    expect(price('ESTATE_STARTER', 'annual')).toBe(25500000);
    expect(periodEnd(new Date('2028-01-31T10:00:00Z'), 'monthly').toISOString()).toBe(
      '2028-02-29T10:00:00.000Z',
    );
  });
  it('prorates only the remaining period and rejects cross-role purchases', () => {
    expect(
      quote('landlord', account, 'LANDLORD_PORTFOLIO', 'monthly', new Date(+now + 15 * day)).amount,
    ).toBe(500000);
    expect(() => quote('agent', null, 'LANDLORD_PRO', 'annual', now)).toThrow();
    expect(() => quote('admin', null, 'AGENT_PRO', 'monthly', now)).toThrow();
    expect(() => quote('tenant', null, 'TENANT_VERIFIED', 'monthly', now)).toThrow();
  });
  it('expires grace at seven days and requires verified identity', () => {
    expect(currentPlan('landlord', account, true, +account.end + 6 * day)).toBe('LANDLORD_PRO');
    expect(currentPlan('landlord', account, true, +account.end + 7 * day)).toBe('LANDLORD_FREE');
    expect(currentPlan('landlord', { ...account, autoRenew: false }, true, +account.end)).toBe(
      'LANDLORD_FREE',
    );
    expect(currentPlan('tenant', { ...account, plan: 'TENANT_VERIFIED' }, false, +now)).toBe(
      'TENANT_FREE',
    );
  });
  it('uses service charge caps, protects deposits and balances payouts', () => {
    for (const [plan, cap] of Object.entries({
      ESTATE_FREE: 250000,
      ESTATE_STARTER: 150000,
      ESTATE_GROWTH: 100000,
      ESTATE_BUSINESS: 75000,
    })) {
      const fees = collectionFees('service_charge', 50000000, { plan, vat: true });
      expect(fees.platformFee).toBe(cap);
      expect(fees.gateway).toBe(200000);
      expect(fees.payeeAmount).toBe(50000000);
      expect(fees.amount).toBe(fees.base + fees.platformFee + fees.gateway + fees.vat);
    }
    expect(collectionFees('caution', 100000).platformFee).toBe(0);
    expect(collectionFees('rent', 100000, { renewal: true }).platformFee).toBe(1500);
    expect(collectionFees('rent', 100000, { agentFee: 10000 }).agentCommission).toBe(6500);
    expect(collectionFees('short_let', 100000).platformFee).toBe(6000);
    expect(collectionFees('sale', 100000).platformFee).toBe(1000);
  });
});
