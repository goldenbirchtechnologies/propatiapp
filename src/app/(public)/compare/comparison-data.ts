import { COMPARISON_ROWS, isUnavailable, rowDiffers, SECTION_NAMES, upfrontCost, type ComparisonListing } from '@/lib/comparison';

export function comparisonSections(listings: ComparisonListing[]) {
  return SECTION_NAMES.filter(section => section !== 'Short-let Details' || listings.some(l => l.listingType === 'short_let'));
}

// The mobile selectors can outlive a removal or a change to the URL.
export function visibleListings(listings: ComparisonListing[], pair: string[], compact: boolean) {
  if (!compact || listings.length <= 2) return listings;
  const [left, right] = pair.map(id => listings.find(l => l.id === id));
  const first = left ?? listings.find(l => l !== right)!;
  const second = right && right !== first ? right : listings.find(l => l !== first)!;
  return [first, second];
}

export function comparisonGroups(listings: ComparisonListing[], differences: boolean, hideMissing: boolean) {
  return comparisonSections(listings).map(section => {
    const rows = COMPARISON_ROWS.filter(row => row.section === section)
      .map(row => ({ ...row, values: listings.map(row.value) }))
      .filter(({ values }) => !hideMissing || !values.every(isUnavailable))
      .filter(({ values }) => !differences || rowDiffers(values));
    // Keep long reference codes and repeated titles below the decision-making fields.
    if (section === 'Overview') {
      const last = ['name', 'reference'];
      rows.sort((a, b) => last.indexOf(a.id) - last.indexOf(b.id));
    }
    return { section, rows };
  });
}

export function lowestCosts(listings: ComparisonListing[]) {
  const first = listings[0];
  if (listings.length < 2 || (!first.pricePeriod && first.listingType !== 'sale') ||
    !listings.every(l => l.listingType === first.listingType && l.pricePeriod === first.pricePeriod)) return {};

  const prices = listings.map(l => l.price);
  const costs = listings.map(upfrontCost);
  const totals = costs.flatMap(cost => cost.total !== null && !cost.unknown.length ? [cost.total] : []);
  return {
    price: new Set(prices).size > 1 ? Math.min(...prices) : undefined,
    upfront: totals.length === listings.length && new Set(totals).size > 1 ? Math.min(...totals) : undefined,
  };
}
