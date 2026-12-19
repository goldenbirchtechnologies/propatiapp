import { describe, expect, it } from 'vitest';
import {
  getActivePortals,
  getPortal,
  getPortalForPath,
  getPublicPortals,
  PORTALS,
  PORTAL_ORIGIN,
} from '@/lib/portal-registry';
import { categories, listingParams, readFilters } from '@/components/properties/marketplace';

describe('portal registry', () => {
  it('resolves every entry, including the root, without treating unknown paths as the homepage', () => {
    for (const portal of Object.values(PORTALS)) {
      if (portal.entryPath) expect(getPortalForPath(portal.entryPath)).toBe(portal);
    }
    expect(getPortalForPath('/dashboard/admin')).toBeUndefined();
    expect(getPortalForPath('/homesick')).toBeUndefined();
    expect(getPortalForPath('/rentals-old')).toBeUndefined();
    expect(getPortal('__proto__')).toBeUndefined();
    expect(getPortal('constructor')).toBeUndefined();
  });

  it.each([
    ['homes', 'buy', 'sale'],
    ['rentals', 'rent', 'rent'],
  ] as const)('routes %s searches through the shared listing API', (id, category, listingType) => {
    const portal = PORTALS[id];
    expect(new URL(portal.entryPath, PORTAL_ORIGIN).href).toBe(`https://propati.ng/${id}`);
    expect(categories[category].path).toBe(portal.entryPath);
    expect(getPortalForPath(categories[category].path)?.id).toBe(id);
    expect(getPortalForPath(`/properties/${category}`)?.id).toBe(id);
    const filters = readFilters(new URLSearchParams('location=Lagos&verifiedOnly=true&maxPrice=7000000&listingType=short_let'));
    const api = listingParams(portal.category, filters, 'newest', 2);
    expect(Object.fromEntries(api)).toMatchObject({
      listingType, location: 'Lagos', verifiedOnly: 'true', maxPrice: '7000000', sortBy: 'newest', page: '2',
    });
  });

  it('maps the existing marketplace routes to their portal surfaces', () => {
    expect(getPortalForPath('/properties')?.id).toBe('homes');
    expect(getPortalForPath('/properties/rent')?.id).toBe('rentals');
    expect(getPortalForPath('/properties/short-let')?.id).toBe('shortlets');
  });

  it('prefers the most specific route', () => {
    expect(getPortalForPath('/properties/short-let/lagos')?.id).toBe('shortlets');
    expect(getPortalForPath('/partners/track')?.id).toBe('partners');
    expect(getPortalForPath('/partners/agent')?.id).toBe('partners');
    expect(getPortalForPath('/partnerships')).toBeUndefined();
  });

  it('does not invent public entry routes for authenticated modules', () => {
    expect(getPortal('finance')?.entryPath).toBeNull();
    expect(getPortal('legal')?.entryPath).toBeNull();
    expect(getPortal('services')?.entryPath).toBeNull();
  });

  it('exposes only public portals through the public directory', () => {
    expect(getPublicPortals().map((portal) => portal.id)).toEqual([
      'main',
      'homes',
      'rentals',
      'shortlets',
      'partners',
    ]);
  });

  it('keeps planned surfaces out of the active set', () => {
    expect(getActivePortals().some((portal) => portal.id === 'ai')).toBe(false);
  });

  it('covers all implemented service domains and keeps short stays on the pilot route', () => {
    const domains = new Set(getActivePortals().flatMap(portal => portal.domains));
    expect([...domains].sort()).toEqual([
      'legal', 'listings', 'management', 'messaging', 'payments', 'properties', 'rentals', 'services',
    ]);
    expect(PORTALS.shortlets.domains).toContain('shortlets');
    expect(PORTALS.shortlets.status).toBe('pilot');
    expect(listingParams(PORTALS.shortlets.category, readFilters(new URLSearchParams()), 'newest', 1)
      .get('listingType')).toBe('short_let');
  });
});
