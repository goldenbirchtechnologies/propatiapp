import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from './render-localized';
import Homepage from '@/app/(public)/_components/homepage';
import HeroSection, { roles } from '@/app/(public)/_components/hero-section';
import { compareHref } from '@/lib/compare-selection';
import { normalizeListing } from '@/components/properties/marketplace';

const auth = vi.hoisted(() => ({ isSignedIn: false }));
vi.mock('@/hooks/usePublicSession', () => ({ usePublicSession: () => auth }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

describe('PropatiBox homepage', () => {
  it.each(['en', 'ha', 'ig', 'yo'] as const)(
    'offers the workspaces, public tools and supporting pages in %s',
    (locale) => {
      const html = renderToStaticMarkup(<Homepage />, locale);
      expect(html.match(/<h1\b/g)).toHaveLength(1);
      expect(html.match(/role="search"/g)).toHaveLength(1);
      for (const path of [
        '/properties',
        '/rentals',
        '/homes',
        '/properties/short-let',
        '/dashboard',
        '/compare',
        '/find-agent',
        '/mortgage-calculator',
        '/verification',
        '/partners',
        '/partners/track',
        '/agreements#calculator-title',
        '/pricing?role=estate_manager#fees',
        '/how-it-works#steps',
        '/contact-us',
      ]) {
        expect(html).toContain('href="' + path);
      }
      for (const role of roles) expect(html).toContain('href="/sign-up?role=' + role + '"');
      expect(html).not.toContain('front.');
      expect(html).not.toContain('/listings/');
      expect(html).not.toContain('role=admin');
    }
  );
  it.each(roles)(
    'directs %s visitors to the right plan without switching a signed-in account',
    (role) => {
      const guest = renderToStaticMarkup(
        <HeroSection role={role} signedIn={false} onChoose={() => {}} />
      );
      const signedIn = renderToStaticMarkup(
        <HeroSection role={role} signedIn onChoose={() => {}} />
      );
      expect(guest).toContain('href="/pricing?role=' + role + '"');
      expect(guest).toContain('href="/sign-up?role=' + role + '"');
      expect(signedIn).toContain('href="/dashboard"');
      expect(signedIn).not.toContain('/sign-up');
    }
  );
  it('keeps example records out of comparison and uses only recorded certification', () => {
    const listing = normalizeListing({
      id: 'listing1',
      price: 55000,
      listingType: 'short_let',
      guests_count: 4,
      verification: { overallStatus: 'in_progress' },
    });
    expect(listing).toMatchObject({
      pricePeriod: 'night',
      verified: false,
      guestsCount: 4,
      image: '',
    });
    expect(
      normalizeListing({ ...listing, verification: { overallStatus: 'certified' } }).verified
    ).toBe(true);
    expect(compareHref([listing.id])).toBe('/compare?ids=listing1');
  });
});
