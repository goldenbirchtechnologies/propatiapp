import { describe, expect, it } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ActiveOrganizationProvider } from '@/contexts/ActiveOrganizationContext';
import Agreements from '@/app/dashboard/estate-manager/agreements/EstateManagerAgreementsClient';
import Subscription from '@/app/dashboard/estate-manager/subscription/page';
import { getSubscriptionPlans } from '@/lib/subscription';
import { renderToStaticMarkup } from './render-localized';

describe('estate manager records', () => {
  it('offers creation without empty search and export controls', () => {
    const html = renderToStaticMarkup(
      <ActiveOrganizationProvider>
        <Agreements initialAgreements={[]} />
      </ActiveOrganizationProvider>
    );
    expect(html).toContain('No agreements yet');
    expect(html).toContain('/dashboard/estate-manager/agreements/new');
    expect(html).not.toContain('Export CSV');
    expect(html).not.toContain('type="search"');
  });

  it('includes partially signed agreements in the filter and links to the record', () => {
    const html = renderToStaticMarkup(
      <ActiveOrganizationProvider>
        <Agreements
          initialAgreements={[
            {
              id: 'lease-982',
              type: 'tenancy',
              status: 'tenant_signed',
              rentAmount: null,
              rentPeriod: null,
              startDate: null,
              endDate: null,
              createdAt: '2026-10-20',
              listing: null,
              tenant: null,
              landlord: null,
            },
          ]}
        />
      </ActiveOrganizationProvider>
    );
    expect(html).toContain('value="tenant_signed"');
    expect(html).toContain('/dashboard/estate-manager/agreements/lease-982');
    expect(html).toContain('Export CSV');
  });

  it('shows the matching plan for growth and only links to settled receipts', () => {
    const org = {
      id: 'org1',
      name: 'Harbour Estate',
      planTier: 'growth',
      slug: 'harbour',
      ownerId: 'owner',
      createdAt: '2026-05-01',
      updatedAt: '2026-10-20',
      maxSeats: 15,
      maxUnits: 50,
    };
    const client = new QueryClient();
    const availablePlans = getSubscriptionPlans();
    client.setQueryData(['estate-settings', 'subscription', org.id], {
      org,
      unitCount: 12,
      teamMemberCount: 3,
      availablePlans,
      planDetails: availablePlans.find((plan) => plan.id === 'professional'),
      subscription: { amount: 60000, status: 'active' },
      billingHistory: [],
    });
    const html = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <ActiveOrganizationProvider initialOrganization={org} initialOrganizations={[org]}>
          <Subscription />
        </ActiveOrganizationProvider>
      </QueryClientProvider>
    );
    expect(html).toMatch(/data-current="true"[^>]*><header><h3>Professional/);
    expect(html).toContain('No settled subscription payments yet.');
    expect(html).not.toContain('/payments/');
  });
});
