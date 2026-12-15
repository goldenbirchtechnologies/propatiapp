import { renderToStaticMarkup } from './render-localized';
import { describe, expect, it, vi } from 'vitest';
import AgentWorkspaceNavigation from '@/components/layout/AgentWorkspaceNavigation';
import Maintenance from '@/app/dashboard/agent/maintenance/AgentMaintenanceClient';
import Inspections from '@/app/dashboard/agent/inspections/AgentInspectionsClient';
import Turnover from '@/app/dashboard/agent/turnover/AgentTurnoverClient';
import Documents from '@/app/dashboard/agent/documents/AgentDocumentsClient';
import Electricity from '@/app/dashboard/agent/electricity/AgentElectricity';
import Collections from '@/app/dashboard/agent/collections/AgentCollectionsClient';
import type { AgentFinanceSummary } from '@/lib/agent-finance-data';

const route = vi.hoisted(() => ({ pathname: '' }));
vi.mock('next/navigation', () => ({
  usePathname: () => route.pathname,
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ refresh: vi.fn() }),
}));

describe('Agent property operations', () => {
  it.each(['electricity', 'maintenance', 'turnover', 'inspections', 'documents', 'collections'])(
    'marks %s as the only current page',
    (slug) => {
      route.pathname = '/dashboard/agent/' + slug;
      const nav = renderToStaticMarkup(<AgentWorkspaceNavigation userRole="agent" />);
      expect(nav.match(/aria-current="page"/g)).toHaveLength(1);
      const active = nav.match(/<a [^>]*aria-current="page"[^>]*>/)?.[0];
      expect(active).toContain(route.pathname);
    }
  );

  it('shows assignment guidance instead of a request form without eligible properties', () => {
    const empty = renderToStaticMarkup(<Maintenance initialTickets={[]} properties={[]} />);
    expect(empty).toContain('View assignments');
    expect(empty).not.toContain('New request');
    const eligible = renderToStaticMarkup(
      <Maintenance
        initialTickets={[]}
        properties={[{ id: 'p', title: 'Park Court', area: 'Ikeja', address: '2 Park Lane' }]}
      />
    );
    expect(eligible).toContain('New request');
    expect(eligible).not.toContain('Export CSV');
    const tasks = renderToStaticMarkup(<Turnover properties={[]} />);
    expect(tasks).not.toContain('New task');
  });

  it('keeps private uploads independent of property access', () => {
    const html = renderToStaticMarkup(<Documents />);
    expect(html).toContain('type="file"');
    expect(html).toContain('Upload private file');
    expect(html).not.toContain('No files yet');
  });

  it('links to the appointment form and hides unavailable reports', () => {
    const html = renderToStaticMarkup(<Inspections initialInspections={[]} />);
    expect(html).toContain('/dashboard/agent/schedule?new=inspection');
    expect(html).not.toContain('Latest report');
    expect(html).not.toContain('Visit dates');
  });

  it('does not show unavailable services as disconnected while loading', () => {
    const html = renderToStaticMarkup(
      <Electricity
        overview={null}
        loading
        error=""
        notice=""
        reload={vi.fn()}
        open={vi.fn()}
        saving={false}
        registration={null}
        query=""
        search={vi.fn()}
        status="all"
        filter={vi.fn()}
        meters={[]}
        requests={null}
        purchases={null}
        options={null}
      />
    );
    expect(html).toContain('Loading records');
    expect(html).not.toContain('Not connected');
    expect(html).not.toContain('Request meter');
  });

  it('shows actual wallet totals without inferring a bank connection from a balance', () => {
    const summary = {
      walletBalance: 123456.78,
      totalInflows: 340000,
      totalOutflows: 15800,
      pendingEscrow: 0,
      commissionHeld: 200,
      walletLocked: true,
    } as AgentFinanceSummary;
    const html = renderToStaticMarkup(
      <Collections summary={summary} platformTxns={[]} walletTxns={[]} />
    );
    expect(html).toContain('₦123,456.78');
    expect(html).toContain('₦15,800.00');
    expect(html).toContain('Wallet locked');
    expect(html).not.toContain('Withdraw funds');
    expect(html).not.toContain('Auto-sweep');
    expect(html).not.toContain('Export CSV');
  });
});
