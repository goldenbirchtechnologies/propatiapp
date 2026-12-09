import { describe, expect, it } from 'vitest';
import { buildingAddress, compareUnitNumbers, isUnitUnderMaintenance, monthlyRent, unitListingStatus } from '@/lib/building-workspace';

describe('building inventory semantics', () => {
  it('orders numeric unit segments without changing stored references', () => {
    const references = ['ACR111', 'ACR12', 'ACR110', 'ACR2', 'ACR11'];
    expect([...references].sort(compareUnitNumbers)).toEqual(['ACR2', 'ACR11', 'ACR12', 'ACR110', 'ACR111']);
    expect(references[0]).toBe('ACR111');
  });
  it('supports multiple numeric segments, leading zeros and large identifiers', () => {
    expect(['B2-10', 'B2-2', 'B10-1'].sort(compareUnitNumbers)).toEqual(['B2-2', 'B2-10', 'B10-1']);
    expect(compareUnitNumbers('A9007199254740993', 'A9007199254740992')).toBeGreaterThan(0);
    expect(compareUnitNumbers('A02', 'A2')).not.toBe(0);
  });
  it('keeps vacancy, physical condition and marketplace publication separate', () => {
    expect(isUnitUnderMaintenance({ status: 'MAINTENANCE', occupancyState: 'vacant' })).toBe(true);
    expect(unitListingStatus({ isListed: false, listing: { status: 'active' } })).toBe('unpublished');
    expect(unitListingStatus({ isListed: true, listing: { status: 'active' } })).toBe('published');
    expect(unitListingStatus({ isListed: false, listing: { status: 'draft' } })).toBe('draft');
    expect(unitListingStatus({ isListed: false })).toBe('not_listed');
  });
  it('does not treat an annual or nightly asking rent as monthly received income', () => {
    expect(monthlyRent({ rent: '1200000', pricePeriod: 'year' })).toBe(100000);
    expect(monthlyRent({ rent: 50000, pricePeriod: 'night' })).toBe(0);
    expect(monthlyRent({ rent: 50000 })).toBe(0);
  });
  it('formats house number and street together while omitting absent fields', () => {
    expect(buildingAddress({ houseNumber: '12', streetAddress: 'Cedar Avenue', city: 'Lekki', state: 'Lagos' })).toBe('12 Cedar Avenue, Lekki, Lagos');
  });
});
