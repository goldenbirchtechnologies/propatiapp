import { renderToStaticMarkup } from './render-localized';
import { describe, expect, it } from 'vitest';
import Tenants from '@/app/dashboard/landlord/tenants/LandlordTenantsClient';
import Applications from '@/app/dashboard/landlord/applications/LandlordApplicationsClient';
import { attachments } from '@/app/dashboard/landlord/applications/attachments';
import Calls from '@/app/dashboard/landlord/screening/LandlordScreeningClient';
import Agents from '@/app/dashboard/landlord/agents/AgentInviteManagementClient';
import { scopeIds } from '@/app/dashboard/landlord/agents/InviteWorkflow';
import { AGENT_PERMISSION_PRESETS } from '@/lib/agent-permissions';

describe('Landlord directories', () => {
  it('gives an empty portfolio a path to the first agreement without claiming rent was paid', () => {
    const html = renderToStaticMarkup(<Tenants tenants={[]} />);
    expect(html).toContain('/dashboard/landlord/agreements/new');
    expect(html).not.toContain('100%');
    expect(html).toContain('No tenants yet');
  });

  it('links the empty application queue to property creation', () => {
    const html = renderToStaticMarkup(<Applications applications={[]} />);
    expect(html).toContain('/dashboard/landlord/properties/new');
    expect(html).toContain('No applications yet');
  });

  it('handles both legacy and native JSON application records', () => {
    expect(
      attachments({
        screeningStatus: '{"credit":"pending"}',
        guarantorData: { name: 'Amina' },
        applicantDocuments: 'bad data',
      })
    ).toEqual({
      screeningStatus: { credit: 'pending' },
      guarantorData: { name: 'Amina' },
      applicantDocuments: [],
    });
  });

  it('shows the local day, time and actual meeting method across midnight in Lagos', () => {
    const html = renderToStaticMarkup(
      <Calls
        applications={[]}
        initialScreenings={[
          {
            id: 'call',
            tenant: 'Amina Ali',
            property: 'Cedar Court',
            status: 'rescheduled',
            date: '2026-12-31T23:30:00Z',
            method: 'Phone call',
            notes: '',
            link: '',
          },
        ]}
      />
    );
    expect(html).toContain('1 Jan 2027');
    expect(html).toContain('00:30');
    expect(html).toContain('Phone call');
    expect(html).toContain('Rescheduled');
  });

  it('shows one row per agent and derives the access label from the actual permissions', () => {
    const invite = {
      id: 'new',
      name: 'Amina Ali',
      email: 'amina@example.test',
      status: 'active',
      createdAt: '2026-12-01',
      properties: [],
      permissions: [...AGENT_PERMISSION_PRESETS['Property Manager']],
      all: false,
    };
    const html = renderToStaticMarkup(
      <Agents
        properties={[]}
        initialInvites={[
          invite,
          { ...invite, id: 'old', status: 'revoked', createdAt: '2026-10-01' },
        ]}
      >
        <div />
      </Agents>
    );
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html.match(/<tbody><tr/g)).toHaveLength(1);
    expect(html).toContain('Property Manager');
    expect(html).not.toContain('1 Oct 2026');
  });

  it('keeps registry properties and their listings together when inviting an agent', () => {
    const base = { title: 'Cedar Court', address: '', area: 'Yaba', state: 'Lagos' };
    const properties = [
      { ...base, id: 'registry', listingIds: ['flat-a', 'flat-b'], propertyIds: ['registry'] },
      { ...base, id: 'legacy', listingIds: ['legacy'], propertyIds: [] },
    ];
    expect(scopeIds(properties, ['registry'])).toEqual({
      listingIds: ['flat-a', 'flat-b'],
      propertyIds: ['registry'],
    });
    expect(scopeIds(properties, [])).toEqual({ listingIds: [], propertyIds: [] });
  });
});
