import { describe, expect, it } from 'vitest';
import { publicationIssues } from '@/lib/public-listing';

const ready = {
  title: 'Three bedroom duplex in Lekki',
  description: 'A three bedroom duplex with a fitted kitchen, two parking spaces and access from Admiralty Way.',
  listingType: 'sale',
  propertyType: 'duplex',
  address: 'Admiralty Way, Lekki Phase 1',
  area: 'Lekki Phase 1',
  state: 'Lagos',
  price: 145000000,
  owner: { fullName: 'Ada Okafor', email: 'ada@example.com' },
};

describe('public listing readiness', () => {
  it('accepts a complete sale listing without requiring photographs', () => {
    expect(publicationIssues(ready)).toEqual([]);
  });

  it('keeps placeholder content and missing contact details unpublished', () => {
    const issues = publicationIssues({ ...ready, title: 'Test Final', description: 'Test description text', owner: { fullName: 'Dev admin' } });
    expect(issues).toEqual(expect.arrayContaining([
      'Add a descriptive property title.',
      'Add a real property description of at least 30 characters.',
      'Add a representative with contact information.',
    ]));
  });

  it('requires real short-let capacity and nightly pricing', () => {
    const issues = publicationIssues({ ...ready, listingType: 'short_let', pricePeriod: 'year', guestsCount: 0, bedsCount: 0 });
    expect(issues).toContain('Set a nightly rate.');
    expect(issues).toContain('Enter guest and bed capacity.');
  });
});
