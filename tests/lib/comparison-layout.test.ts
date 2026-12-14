import { describe, expect, it } from 'vitest';
import { comparisonGroups, lowestCosts, visibleListings } from '@/app/(public)/compare/comparison-data';
import type { ComparisonListing } from '@/lib/comparison';

function rental(id: string, price: number): ComparisonListing {
  return {
    id, price, listingType: 'rent', pricePeriod: 'year', title: 'Home ' + id,
    cautionDeposit: 0, serviceCharge: 0, agreementFee: 0, agencyFee: 0, stampDuty: 0,
    verification: { status: 'not_verified', documents: [] }, amenities: [], houseRules: [],
  } as unknown as ComparisonListing;
}

const homes = [rental('a', 100000), rental('b', 200000), rental('c', 100000), rental('d', 300000)];

describe('comparison layout', () => {
  it('keeps an ordered pair on small screens and all columns on desktop', () => {
    expect(visibleListings(homes, ['d', 'b'], true)).toEqual([homes[3], homes[1]]);
    expect(visibleListings(homes, ['d', 'b'], false)).toEqual(homes);
    expect(visibleListings(homes, ['removed', 'a'], true)).toEqual([homes[1], homes[0]]);
    expect(visibleListings([homes[0]], ['a', 'b'], true)).toEqual([homes[0]]);
  });

  it('compares values for the visible pair and excludes fields with no data when requested', () => {
    const pair = visibleListings(homes, ['c', 'a'], true);
    const rows = comparisonGroups(pair, true, true).flatMap(group => group.rows);
    expect(rows.find(row => row.id === 'name')?.values).toEqual(['Home c', 'Home a']);
    expect(rows.some(row => row.id === 'price')).toBe(false);
    expect(rows.some(row => row.id === 'utility-0')).toBe(false);
    expect(comparisonGroups(homes, true, true).flatMap(g => g.rows).find(row => row.id === 'price')?.values).toHaveLength(4);
  });

  it('offers short-let details only when a visible listing has a short let', () => {
    expect(comparisonGroups(homes, false, false).map(g => g.section)).not.toContain('Short-let Details');
    const stay = { ...homes[0], listingType: 'short_let', pricePeriod: 'night' };
    expect(comparisonGroups([stay, homes[1]], false, false).map(g => g.section)).toContain('Short-let Details');
  });

  it('avoids ranking unlike prices, identical amounts and incomplete cost totals', () => {
    expect(lowestCosts(homes)).toEqual({ price: 100000, upfront: 100000 });
    expect(lowestCosts([homes[0], homes[2]]).price).toBeUndefined();
    expect(lowestCosts([homes[0], { ...homes[1], pricePeriod: 'month' }])).toEqual({});
    expect(lowestCosts([homes[0], { ...homes[1], listingType: 'commercial' }])).toEqual({});
    expect(lowestCosts(homes.map(l => ({ ...l, pricePeriod: null })))).toEqual({});
    expect(lowestCosts([homes[0], { ...homes[1], serviceCharge: null }]).upfront).toBeUndefined();
  });
});
