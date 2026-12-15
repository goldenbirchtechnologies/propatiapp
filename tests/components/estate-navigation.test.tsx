import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ESTATE_MANAGER_NAVIGATION, estateMenuPath, getActiveNavHref } from '@/lib/navigation';
import { getWorkspaceTabs } from '@/lib/workspace-navigation';

const home = '/dashboard/estate-manager';
const items = ESTATE_MANAGER_NAVIGATION.flatMap(section => section.items);
const links = items.flatMap(item => [item, ...(item.children ?? [])]);

describe('estate manager workspace navigation', () => {
  it.each(['organizations', 'invite-property-manager'])('groups %s with organization access', path => {
    const { tabs } = getWorkspaceTabs('estate_manager', home + '/' + path);
    expect(tabs.map(tab => tab.href)).toEqual([home + '/organizations', home + '/invite-property-manager']);
  });

  it('keeps the same four workspace shortcuts as the landlord shell', () => {
    expect(items.flatMap(item => item.mobileLabel || [])).toEqual(['Home', 'Portfolio', 'Tenants', 'Messages']);
  });

  it('resolves every sidebar link once, including compact menus', () => {
    const hrefs = links.map(item => item.href!);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    for (const href of hrefs) {
      const url = new URL(href, 'https://example.com');
      const path = estateMenuPath(url.pathname, url.searchParams.get('tab'));
      expect(getActiveNavHref(ESTATE_MANAGER_NAVIGATION, path), href).toBe(href);
      if (href !== '/support') {
        expect(existsSync('src/app' + url.pathname + '/page.tsx'), href).toBe(true);
      }
    }
  });

  it.each([
    ['portfolio', 'portfolio', 'portfolio'],
    ['portfolio', 'other', 'portfolio'],
    ['portfolio/buildings/record-id', null, 'portfolio?tab=buildings'],
    ['units/record-id', null, 'portfolio?tab=units'],
    ['listings/new', null, 'portfolio?tab=listings'],
    ['shortlets/reservations/record-id', 'units', 'shortlets/reservations'],
    ['financials/scenario', null, 'financials'],
  ])('identifies the active destination on %s', (pathname, tab, expected) => {
    const path = estateMenuPath(home + '/' + pathname, tab);
    expect(getActiveNavHref(ESTATE_MANAGER_NAVIGATION, path)).toBe(home + '/' + expected);
  });
});
