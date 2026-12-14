import { describe, expect, it } from 'vitest';
import {
  buildSearchParams,
  emptyFilters,
  filterChips,
  filterError,
  listingParams,
  readFilters,
} from './marketplace';

describe('marketplace search', () => {
  it.each([
    ['all', '', ''],
    ['buy', 'listingType', 'sale'],
    ['rent', 'listingType', 'rent'],
    ['short-let', 'listingType', 'short_let'],
    ['commercial', 'collection', 'commercial'],
    ['land', 'collection', 'land'],
    ['featured', 'collection', 'featured'],
  ] as const)('loads the %s collection', (category, key, value) => {
    const params = listingParams(category, emptyFilters, 'recommended', 2);
    expect(Object.fromEntries(params)).toEqual({
      page: '2',
      limit: '24',
      ...(key ? { [key]: value } : {}),
    });
  });

  it('preserves single bedroom and bathroom filters through a shared URL', () => {
    const filters = {
      ...emptyFilters,
      location: 'Victoria Island',
      query: 'serviced',
      beds: '1',
      baths: '1',
      furnished: 'unfurnished',
      amenities: ['Parking', 'Wi-Fi'],
      verifiedOnly: true,
    };
    const params = buildSearchParams(filters, 'price_asc');
    expect(readFilters(params)).toEqual(filters);
    const api = listingParams('rent', readFilters(params), params.get('sort')!, 1);
    expect(Object.fromEntries(api)).toMatchObject({
      location: 'Victoria Island',
      q: 'serviced',
      minBedrooms: '1',
      minBathrooms: '1',
      verifiedOnly: 'true',
      amenities: 'Parking,Wi-Fi',
      furnished: 'false',
      sortBy: 'price_asc',
    });
    expect(api.has('minGuests')).toBe(false);
  });

  it('clears grouped dates and price ranges independently of guests and instant booking', () => {
    const filters = {
      ...emptyFilters,
      checkIn: '2027-01-02',
      checkOut: '2027-01-04',
      guests: '3',
      instantBook: true,
      minPrice: '50000',
      maxPrice: '90000',
    };
    const chips = filterChips(filters);
    expect(chips.map(({ key }) => key)).toEqual(['minPrice', 'checkIn', 'guests', 'instantBook']);
    const next = { ...filters, ...chips[0].clear, ...chips[1].clear };
    expect(Object.fromEntries(listingParams('short-let', next, 'recommended', 1))).toEqual({
      limit: '24',
      page: '1',
      listingType: 'short_let',
      minGuests: '3',
      instantBook: 'true',
    });
  });

  it('rejects backwards ranges and partial dates', () => {
    expect(filterError({ ...emptyFilters, minPrice: '200', maxPrice: '100' })).toBeTruthy();
    expect(filterError({ ...emptyFilters, minSize: '120', maxSize: '110' })).toBeTruthy();
    expect(filterError({ ...emptyFilters, checkIn: '2027-01-02' })).toBeTruthy();
    expect(
      filterError({ ...emptyFilters, checkIn: '2027-01-02', checkOut: '2027-01-01' }),
    ).toBeTruthy();
    expect(filterError({ ...emptyFilters, checkIn: '2027-01-02', checkOut: '2027-01-03' })).toBe(
      '',
    );
  });
});
