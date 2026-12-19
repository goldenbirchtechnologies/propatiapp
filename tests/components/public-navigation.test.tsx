import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from './render-localized';
import { PublicLayout } from '@/components/layout/stitch-layout';
import { discovery, listingDestination, publicDestination } from '@/components/layout/public-navigation';

const route = vi.hoisted(() => ({ path: '/', signedIn: false }));
vi.mock('next/navigation', () => ({ usePathname: () => route.path }));
vi.mock('@/hooks/usePublicSession', () => ({
  usePublicSession: () => ({ isSignedIn: route.signedIn, userId: route.signedIn ? 'member' : null }),
}));
vi.mock('@clerk/nextjs', () => ({
  useUser: () => ({ user: { fullName: 'Ada Eze' } }),
  useClerk: () => ({ signOut: vi.fn() }),
}));
vi.mock('@/components/features/localization/locale-switcher', () => ({ LocaleSwitcher: () => null }));

describe('public navigation', () => {
  it.each(['en', 'yo', 'ha', 'ig'] as const)('keeps one illustrated header on every marketplace in %s', locale => {
    for (const path of ['/', '/homes', '/rentals', '/properties/short-let', '/listings/abc', '/saved/abc', '/compare']) {
      route.path = path;
      const html = renderToStaticMarkup(<PublicLayout>Content</PublicLayout>, locale);
      expect(html.match(/<header/g)).toHaveLength(1);
      const header = html.split('</header>')[0];
      for (const link of discovery) {
        expect(header).toContain('href="' + link.href + '"');
        expect(header).toContain('/images/open-house/' + link.art + '.webp');
      }
      expect(header.match(/aria-current="page"/g) ?? []).toHaveLength(
        discovery.some(link => link.href === path) ? 1 : 0,
      );
      expect(html).toContain('/images/open-house/day.webp');
      expect(html).toContain('href="/terms-of-agreement"');
    }
  });

  it.each([
    ['short_let', 'short-let', '/properties/short-let'],
    ['rent', 'rent', '/rentals'],
    ['sale', 'buy', '/homes'],
  ])('resolves %s from a card, a direct link or a conflicting search', (type, from, href) => {
    expect(listingDestination(from)).toBe(href);
    expect(listingDestination(null, type)).toBe(href);
    expect(listingDestination('buy', type)).toBe(href);
    expect(publicDestination('/listings/abc', { id: 'abc', href })).toBe(href);
    expect(publicDestination('/saved/abc', { id: 'abc', href })).toBe(href);
    expect(publicDestination('/listings/other', { id: 'abc', href })).not.toBe(href);
  });

  it('keeps aliases and property collections distinct from Buy', () => {
    expect(publicDestination('/properties')).toBe('/properties');
    expect(publicDestination('/properties/buy')).toBe('/homes');
    expect(publicDestination('/properties/rent')).toBe('/rentals');
    expect(listingDestination('land', 'sale', 'land')).toBe('/properties/land');
    expect(listingDestination('commercial', 'rent', 'office')).toBe('/properties/commercial');
    expect(listingDestination('commercial', 'short_let', 'house')).toBe('/properties/short-let');
    expect(listingDestination('constructor')).toBeUndefined();
  });

  it('keeps the same categories and uses the dashboard fallback for a signed-in visitor', () => {
    route.path = '/properties/short-let';
    route.signedIn = true;
    const header = renderToStaticMarkup(<PublicLayout>Content</PublicLayout>).split('</header>')[0];
    route.signedIn = false;
    expect(header).toContain('Ada');
    expect(header).toContain('href="/dashboard"');
    expect(header).not.toContain('href="/sign-in"');
    for (const link of discovery) expect(header).toContain('href="' + link.href + '"');
  });
});
