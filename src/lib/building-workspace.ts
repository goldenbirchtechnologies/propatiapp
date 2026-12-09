/** Unit numbers are stored as references, not as integer IDs. Compare their
 * numeric segments independently (ACR11, ACR12, ACR110), without rewriting them. */
export function compareUnitNumbers(a: string, b: string): number {
  const left = a.match(/\d+|\D+/g) || [];
  const right = b.match(/\d+|\D+/g) || [];
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    const x = left[i]; const y = right[i];
    if (/^\d+$/.test(x) && /^\d+$/.test(y)) {
      const nx = BigInt(x); const ny = BigInt(y);
      if (nx !== ny) return nx < ny ? -1 : 1;
    } else {
      const result = x.localeCompare(y, 'en', { sensitivity: 'base' });
      if (result) return result;
    }
  }
  return left.length - right.length || a.localeCompare(b, 'en');
}

export function isUnitUnderMaintenance(unit: { status: string; occupancyState: string }) {
  return unit.status === 'MAINTENANCE' || unit.occupancyState === 'under_maintenance';
}

export function unitListingStatus(unit: { isListed: boolean; listing?: { status?: string } | null }) {
  if (!unit.listing) return 'not_listed';
  if (unit.isListed && unit.listing.status === 'active') return 'published';
  return unit.listing.status === 'active' ? 'unpublished' : unit.listing.status || 'not_listed';
}

export function buildingAddress(building: { houseNumber?: string | null; streetAddress?: string | null; city?: string | null; state?: string | null; country?: string | null }) {
  const street = [building.houseNumber, building.streetAddress].filter(Boolean).join(' ');
  return [street, building.city, building.state, building.country].filter(Boolean).join(', ');
}

export function monthlyRent(unit: { rent: unknown; pricePeriod?: string | null }) {
  const rent = Number(unit.rent || 0);
  if (unit.pricePeriod === 'month') return rent;
  if (unit.pricePeriod === 'year') return rent / 12;
  // A nightly rate, sale price or unspecified period is not monthly income.
  return 0;
}
