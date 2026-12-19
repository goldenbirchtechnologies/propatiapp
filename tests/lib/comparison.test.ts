import { describe, expect, it } from 'vitest';
import { COMPARISON_ROWS, priceLabel, rowDiffers, upfrontCost, type ComparisonListing } from '@/lib/comparison';

const listing = {
  listingType: 'rent', price: 100_000, pricePeriod: 'month', cautionDeposit: 50_000,
  serviceCharge: 10_000, agreementFee: 20_000, agencyFee: 20_000, stampDuty: null,
} as ComparisonListing;

describe('comparison decision calculations', () => {
  it('adds no estimated duty when the annualised rent is below the configured threshold', () => {
    expect(priceLabel(listing)).toBe('₦100,000 / month');
    expect(upfrontCost(listing)).toMatchObject({ total: 200_000, unknown: [] });
  });
  it('annualises monthly rent for the estimate but charges only one base period upfront', () => {
    const monthly = { ...listing, price: 1_000_000 };
    const annual = { ...listing, price: 12_000_000, pricePeriod: 'year' };
    const duty = COMPARISON_ROWS.find(row => row.id === 'stamp')!;
    expect(duty.value(monthly)).toBe('₦93,600 estimated');
    expect(duty.value(annual)).toBe(duty.value(monthly));
    expect(upfrontCost(monthly)).toMatchObject({ total: 1_193_600, unknown: [] });
    expect(upfrontCost(annual)).toMatchObject({ total: 12_193_600, unknown: [] });
    expect(upfrontCost({ ...monthly, stampDuty: 0 }).total).toBe(1_100_000);
  });
  it('does not assume an annual basis for short lets or a lease term for commercial property', () => {
    expect(upfrontCost({ ...listing, listingType: 'short_let', pricePeriod: 'night' }).total).toBeNull();
    expect(upfrontCost({ ...listing, listingType: 'commercial' }).unknown).toContain('stamp duty');
  });
  it('treats missing values as unresolved, not as meaningful matches', () => {
    expect(rowDiffers(['Not provided', 'Not provided'])).toBe(true);
    expect(rowDiffers(['₦100,000', '₦100,000'])).toBe(false);
    expect(rowDiffers(['₦100,000', '₦120,000'])).toBe(true);
  });
  it('does not present a sale price as recurring or a weekly short-let rate as nightly', () => {
    const recurring = COMPARISON_ROWS.find(row => row.id === 'recurring')!;
    const nightly = COMPARISON_ROWS.find(row => row.id === 'nightly')!;
    expect(recurring.value({ ...listing, listingType: 'sale', pricePeriod: 'total' })).toBe('Not applicable');
    expect(nightly.value({ ...listing, listingType: 'short_let', pricePeriod: 'week' })).toBe('Not provided');
  });
});
