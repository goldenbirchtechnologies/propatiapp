import { existsSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TenantBreadcrumb, TenantSections } from '@/components/layout/TenantSections';
import { getDashboardPageTitle } from '@/lib/dashboard-titles';
import { getActiveNavHref, TENANT_NAVIGATION } from '@/lib/navigation';

const home = '/dashboard/tenant';
const items = TENANT_NAVIGATION.flatMap((entry) => ('items' in entry ? entry.items : [entry]));
const links = items.flatMap((item) => [item, ...(item.children ?? [])]);

describe('tenant navigation', () => {
  it('resolves each sidebar destination to its own page and unique active state', () => {
    const targets = links.map((item) => item.href!);
    expect(new Set(targets).size).toBe(targets.length);
    for (const href of targets) {
      expect(existsSync('src/app' + href + '/page.tsx'), href).toBe(true);
      expect(getActiveNavHref(TENANT_NAVIGATION, href)).toBe(href);
    }
  });

  it.each([
    ['applications/record-id', 'applications', 'Application details'],
    ['agreements/record-id/sign', 'agreements', 'Signing details'],
    ['payments/methods/new', 'payments/methods', 'Add payment method'],
    ['payments/record-id/receipt', 'payments', 'Payment receipt'],
    ['reservations/record-id', 'reservations', 'Reservation details'],
    ['screening/record-id', 'screening', 'Screening details'],
    ['maintenance/record-id', 'maintenance', 'Request details'],
    ['messages/record-id', 'messages', 'Conversation'],
  ])('labels %s without exposing a record ID', (path, active, label) => {
    const pathname = home + '/' + path;
    expect(getActiveNavHref(TENANT_NAVIGATION, pathname)).toBe(home + '/' + active);
    expect(getDashboardPageTitle(pathname, 'tenant')).toBe(label + ' - Tenant');
  });

  it('links signing back to the agreement being reviewed', () => {
    const parent = items.find((item) => item.href === home + '/agreements');
    const html = renderToStaticMarkup(
      <TenantBreadcrumb
        parent={parent}
        current={parent}
        detail="Signing details"
        pathname={home + '/agreements/example/sign'}
      />
    );
    expect(html).toContain('href="/dashboard/tenant/agreements/example"');
  });

  it.each(['receipts', 'invoices', 'settings/mfa', 'maintenance/new', 'search'])(
    'marks exactly one related link for %s',
    (path) => {
      const current = links.find((item) => item.href === home + '/' + path);
      const parent = items.find((item) => item === current || item.children?.includes(current!));
      const html = renderToStaticMarkup(
        <TenantSections items={items} parent={parent} current={current} />
      );
      expect(html).toContain('href="' + home + '/' + path + '"');
      expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    }
  );
});
