import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from './render-localized';
import Homes from '@/app/(public)/homes/page';
import Rentals from '@/app/(public)/rentals/page';
import PropertyCategoryPage from '@/app/(public)/properties/[category]/page';
import { discoveryMetadata } from '@/app/(public)/_components/discovery-portal';
import PortalDirectory from '@/app/(public)/_components/portal-directory';
import { relatedSearch } from '@/components/properties/PortalChoices';
import { emptyFilters } from '@/components/properties/marketplace';
import StayDiscovery, { StayCard } from '@/components/properties/StayDiscovery';
import { MortgageCalculator } from '@/app/(public)/mortgage-calculator/mortgage-calculator';
import en from '../../messages/en.json';

vi.mock('next-intl/server', () => ({
  getTranslations: async () => (key: keyof typeof en.discovery) => en.discovery[key],
}));
vi.mock('@/hooks/usePublicSession', () => ({ usePublicSession: () => ({ isSignedIn: false, userId: null }) }));

describe('public discovery', () => {
  it.each(['en', 'yo', 'ig', 'ha'] as const)('renders the shortlet search and destination links in %s', async locale => {
    const page = await PropertyCategoryPage({ params: Promise.resolve({ category: 'short-let' }) });
    const html = renderToStaticMarkup(page, locale);
    expect(html.match(/role="search"/g)).toHaveLength(1);
    expect(html).toContain('id="stay-dates"');
    expect(html).toContain('id="stay-guests"');
    expect(html).toContain('href="/properties/short-let?location=Victoria+Island"');
    expect(html).toContain('href="/properties/short-let?location=Abuja"');
    expect(html).not.toContain('staySearch.');
  });

  it('never treats destination artwork as a published stay', () => {
    const html = renderToStaticMarkup(
      <StayDiscovery loading={false} error={false} retry={vi.fn()}>{[]}</StayDiscovery>,
    );
    expect(html).toContain('Lekki Phase 1');
    expect(html).not.toContain('href="/listings/');
    expect(html).not.toContain('₦');
    expect(html).not.toContain('Verified');
  });

  it('uses the listing price, verification and trip context without substituting missing photos', () => {
    const html = renderToStaticMarkup(
      <StayCard listing={{
        id: 'example', title: 'Test stay', address: '', area: 'Jabi', state: 'Abuja',
        price: 54000, pricePeriod: 'night', beds: 1, baths: 1, toilets: 1, sqm: 42,
        image: '', listingType: 'short_let', propertyType: 'apartment', verified: true,
        imageCount: 0, guestsCount: 2, bedsCount: 1,
      }} context={new URLSearchParams('from=short-let&guests=2')} view="grid"
        saved={false} onSave={vi.fn()} compared={false} onCompare={vi.fn()} compareDisabled={false} />,
    );
    expect(html).toContain('/listings/example?from=short-let&amp;guests=2');
    expect(html).toContain('₦54,000 per night');
    expect(html).toContain('Verified');
    expect(html).toContain(en.discovery.photosPending);
    expect(html).not.toContain('/images/shortlets/');
  });

  it.each(['en', 'yo', 'ig', 'ha'] as const)('links from the main directory in %s', locale => {
    const html = renderToStaticMarkup(<PortalDirectory />, locale);
    for (const path of ['/homes', '/rentals', '/properties/short-let', '/dashboard']) {
      expect(html).toContain(`href="${path}"`);
    }
    expect(html).not.toContain('portals.');
  });

  it('keeps compatible preferences when changing markets and drops the previous budget', () => {
    const href = relatedSearch('buy', {
      ...emptyFilters, location: 'Port Harcourt', beds: '3', minPrice: '900000',
      pricePeriod: 'month', availability: 'now',
    });
    expect(href).toBe('/homes?location=Port+Harcourt&beds=3');
  });

  it('uses the selected listing price for the deposit and budget link', () => {
    const html = renderToStaticMarkup(<MortgageCalculator priceFromListing={34_000_000} />);
    expect(html).toContain('value="34000000"');
    expect(html).toContain('value="6800000"');
    expect(html).toContain('href="/homes?maxPrice=34000000"');
  });

  it.each([
    ['homes', Homes, 'buy', 'Homes for sale', '/mortgage-calculator'],
    ['rentals', Rentals, 'rent', 'Homes for rent', '/verification'],
  ] as const)('renders %s and its original route with one search form', async (id, Page, category, heading, tool) => {
    const original = await PropertyCategoryPage({ params: Promise.resolve({ category }) });
    for (const element of [<Page key={id} />, original]) {
      const html = renderToStaticMarkup(element);
      expect(html).toContain(`data-portal="${id}"`);
      expect(html).toContain(heading);
      expect(html).toContain(category === 'buy' ? en.portals.reviewed : en.portals.monthly);
      expect(html).not.toContain(category === 'buy' ? en.portals.monthly : en.portals.reviewed);
      expect(html).toContain(category === 'buy' ? 'href="/rentals"' : 'href="/homes"');
      expect(html.match(/role="search"/g)).toHaveLength(1);
      expect(html).toContain(`value="${category}" selected=""`);
      expect(html).toContain(`href="${tool}"`);
      expect(html).toContain('id="marketplace-results"');
    }
    const metadata = await discoveryMetadata(id);
    expect(metadata.alternates?.canonical).toBe(`https://propati.ng/${id}`);
    expect(metadata.title).toBe(heading + ' in Nigeria');
  });
});
