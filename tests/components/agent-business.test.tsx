import { renderToStaticMarkup } from './render-localized';
import { describe, expect, it, vi } from 'vitest';
import AgentWorkspaceNavigation from '@/components/layout/AgentWorkspaceNavigation';
import AgentAnalyticsClient from '@/app/dashboard/agent/analytics/AgentAnalyticsClient';
import AgentLeadsClient from '@/app/dashboard/agent/leads/AgentLeadsClient';
import AgentApplicationsClient from '@/app/dashboard/agent/applications/AgentApplicationsClient';

const route = vi.hoisted(() => ({ pathname: '', search: '' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  usePathname: () => route.pathname,
  useSearchParams: () => new URLSearchParams(route.search),
}));

describe('Agent business workspace', () => {
  it('keeps the pipeline and its selected type active with extra query parameters', () => {
    route.pathname = '/dashboard/agent/pipeline';
    route.search = 'view=ledger&type=share';
    const html = renderToStaticMarkup(<AgentWorkspaceNavigation userRole="agent" />);
    expect(html.match(/aria-current="page"/g)).toHaveLength(2);
    expect(html).toMatch(/<a (?=[^>]*aria-current="page")[^>]*>Share<\/a>/);
  });

  it('keeps listing creation under My listings without repeating the action', () => {
    route.pathname = '/dashboard/agent/listings/new';
    route.search = '';
    const html = renderToStaticMarkup(<AgentWorkspaceNavigation userRole="agent" />);
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).not.toContain('Create listing');
  });

  it('only opens the prospect form for an eligible property', () => {
    route.search = 'new=1';
    const empty = renderToStaticMarkup(<AgentLeadsClient initialLeads={[]} properties={[]} />);
    expect(empty).toContain('View assignments');
    expect(empty).not.toContain('Save lead');
    const assigned = renderToStaticMarkup(
      <AgentLeadsClient
        initialLeads={[]}
        properties={[{ id: 'a', title: 'Garden Terrace', address: 'Ikeja' }]}
      />
    );
    expect(assigned).toContain('Save lead');
  });

  it('shows the empty application queue without redundant filters', () => {
    route.pathname = '/dashboard/agent/applications';
    route.search = '';
    const html = renderToStaticMarkup(
      <AgentApplicationsClient
        initialApplications={[]}
        conversations={[]}
        messagesByConversation={{}}
        properties={[]}
      />
    );
    expect(html).toContain('No applications yet');
    expect(html).not.toContain('Search applications');
  });

  it('calculates qualification and sources from received leads', () => {
    const leads = ['qualified', 'new'].map((stage) => ({
      id: stage,
      stage,
      source: 'referral',
      createdAt: '2026-12-10',
    }));
    const html = renderToStaticMarkup(
      <AgentAnalyticsClient
        data={{
          leads,
          listings: [],
          viewings: [],
          agreements: 0,
          leadsThisMonth: 2,
          completedViewings: 0,
        }}
      />
    );
    expect(html).toContain('50%');
    expect(html).toContain('referral');
  });
});
