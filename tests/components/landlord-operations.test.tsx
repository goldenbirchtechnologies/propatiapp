import { renderToStaticMarkup } from './render-localized';
import { describe, it, expect } from 'vitest';
import Documents from '@/app/dashboard/landlord/agreements/LandlordAgreementsClient';
import type { AgreementRow } from '@/app/dashboard/landlord/agreements/AgreementPage';
import Turnover from '@/app/dashboard/landlord/turnover/TurnoverClient';
import Maintenance from '@/app/dashboard/landlord/maintenance/LandlordMaintenanceClient';
import Electricity from '@/components/electricity/ElectricityWorkspace';

const agreement: AgreementRow = {
  id: 'lease1',
  status: 'tenant_signed',
  type: 'rental',
  rentAmount: 750000,
  rentPeriod: 'monthly',
  cautionDeposit: null,
  serviceCharge: 35000,
  noticePeriodDays: 30,
  specialClauses: null,
  listing: {
    id: 'a',
    title: 'Harbour offices',
    listingType: 'commercial',
    area: 'Marina',
    state: 'Lagos',
  },
  tenant: { id: 'b', fullName: 'Tola Bello', email: 'tola@example.com' },
  startDate: '2026-04-01',
  endDate: '2027-04-01',
  tenantSignedAt: '2026-03-15',
  landlordSignedAt: undefined,
  createdAt: '2026-03-01',
  updatedAt: '2026-03-15',
  expiring: false,
  stampDuty: null,
};

describe('Landlord agreements and operations', () => {
  it.each(['agreements', 'leases', 'negotiation', 'review'] as const)(
    'keeps the empty %s view factual',
    (view) => {
      const html = renderToStaticMarkup(<Documents view={view} rows={[]} />);
      expect(html).not.toMatch(/compliant|secured|decrypted/i);
      expect(html).toContain(
        view === 'review' ? 'Nothing to review' : '/dashboard/landlord/agreements/new'
      );
    }
  );
  it('links a tenant-signed agreement to review and shows recorded terms', () => {
    const html = renderToStaticMarkup(<Documents view="review" rows={[agreement]} />);
    expect(html).toContain('/dashboard/landlord/agreements/lease1/sign');
    expect(html).toContain('₦750,000');
    expect(html).toContain('₦35,000');
    expect(html).toContain('No record');
  });
  it('offers a PDF for a signed lease without prompting a second signature', () => {
    const html = renderToStaticMarkup(
      <Documents
        view="leases"
        rows={[{ ...agreement, status: 'fully_signed', landlordSignedAt: '2026-03-17' }]}
      />
    );
    expect(html).toContain('/api/agreements/lease1/pdf');
    expect(html).not.toContain('lease1/sign');
  });
  it('uses Lagos time for handovers across a date boundary', () => {
    const html = renderToStaticMarkup(
      <Turnover
        initialTasks={[
          {
            id: 't',
            priority: 'high',
            status: 'assigned',
            notes: null,
            assignedToUser: null,
            listing: null,
            scheduledEnd: '2026-12-31T23:30:00Z',
            checklist: { items: ['Test the taps'] },
          },
        ]}
      />
    );
    expect(html).toContain('Test the taps');
    expect(html).toContain('1 Jan 2027');
    expect(html).toContain('00:30 WAT');
  });
  it('does not report zero repairs or unavailable services before loading', () => {
    const repairs = renderToStaticMarkup(<Maintenance properties={[]} />);
    const meters = renderToStaticMarkup(<Electricity role="landlord" />);
    expect(repairs).toContain('Loading records');
    expect(repairs).not.toContain('No maintenance requests');
    expect(meters).toContain('role="status" aria-busy="true"');
    expect(meters).toContain('Loading electricity workspace');
    expect(meters).not.toContain('Portfolio electricity health');
    expect(meters).not.toContain('Not connected');
  });
});
