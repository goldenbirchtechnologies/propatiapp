import { describe, expect, it } from 'vitest';
import { featureMinimumPlans, planMeetsMinimum } from '@/lib/entitlements';

describe('subscription entitlements', () => {
  it('keeps plans ordered within their own role', () => {
    expect(planMeetsMinimum('LANDLORD_FREE', 'LANDLORD_PRO')).toBe(false);
    expect(planMeetsMinimum('LANDLORD_PRO', 'LANDLORD_PRO')).toBe(true);
    expect(planMeetsMinimum('LANDLORD_PORTFOLIO', 'LANDLORD_PRO')).toBe(true);
    expect(planMeetsMinimum('AGENT_FREE', 'LANDLORD_PRO')).toBe(false);
    expect(planMeetsMinimum('ESTATE_STARTER', 'ESTATE_GROWTH')).toBe(false);
  });

  it('maps paid capabilities to their minimum plans', () => {
    expect(featureMinimumPlans['landlord.revenue_forecasts']).toBe('LANDLORD_PRO');
    expect(featureMinimumPlans['agent.boosts']).toBe('AGENT_PRO');
    expect(featureMinimumPlans['estate.automated_billing']).toBe('ESTATE_STARTER');
    expect(featureMinimumPlans['estate.shortlets']).toBe('ESTATE_GROWTH');
  });

  it('allows platform admins to bypass customer plan checks', () => {
    expect(planMeetsMinimum(null, 'ESTATE_GROWTH')).toBe(true);
  });
});
