import { describe, expect, it, vi } from 'vitest';
import EstateManagerElectricity from '@/app/dashboard/estate-manager/electricity/EstateManagerElectricity';
import {
  matchesSearch, matchesStatus, paymentMessage, purchaseLocation,
} from '@/app/dashboard/estate-manager/electricity/portfolio';
import type { ElectricityMeter, ElectricityTransaction, Overview } from '@/components/electricity/client';
import { getElectricityMeterScope } from '@/lib/electricity/access';
import { renderToStaticMarkup } from './render-localized';

vi.mock('@/contexts/ActiveOrganizationContext', () => ({
  useActiveOrganization: () => ({ organization: { name: 'Estate office' }, organizations: [] }),
}));
vi.mock('@/lib/agent-access', () => ({}));

const meter: ElectricityMeter = {
  id: 'm1', meterNumber: '002749582', meterType: 'prepaid', disco: 'IKEDC', brand: 'Mojec', model: 'MT-100',
  serialNumber: null, purpose: null, registeredAt: null, lastSuccessfulReading: null, lastCommunicationAt: null,
  verificationStatus: 'verified', registrationStatus: 'active', assignmentKind: 'unit', isShared: false,
  property: { id: 'p1', name: 'Palm Estate' }, listing: null, building: { id: 'b1', name: 'Block B' },
  unit: { id: 'u1', buildingName: null, unitNumber: 'Flat 02' }, monitoringStatus: 'active',
  connectivityStatus: 'delayed', vendingProvider: null, monitoringProvider: null, latestReading: null,
  vendingAvailable: false, monitoringAvailable: false,
};

const overview: Overview = {
  meters: [meter], transactions: [], requests: [], locations: [], limited: false,
  summary: { meterCount: 1, verifiedCount: 1, monitoredCount: 1, attentionCount: 0 },
  services: { vendingAvailable: false, monitoringAvailable: false },
};

const order: ElectricityTransaction = {
  id: 't1', reference: 'ELECTRICITY_order', meter, paymentStatus: 'paid', vendingStatus: 'successful',
  tokenDeliveryStatus: 'delivered', amount: 1650, currency: 'NGN', fees: 0, unitsPurchased: null,
  paymentReference: null, providerReference: null, createdAt: '2026-12-10T12:00:00Z',
};

function render(data: Overview | null, error = '') {
  const noop = vi.fn();
  return renderToStaticMarkup(<EstateManagerElectricity
    overview={data} loading={!data && !error} error={error} syncedAt={null} reload={noop} notify={noop} notice=""
    registration={{ open: false, saving: false, error: '', show: noop, close: noop, submit: noop }}
  />);
}

describe('estate manager electricity', () => {
  it('uses the manager’s organisation ownership for unit, common-area and listing access', async () => {
    const scope = await getElectricityMeterScope('manager', 'estate_manager');
    const organization = { is: { ownerId: 'manager' } };
    expect(scope.OR).toEqual([
      { unit: { is: { organization } } },
      { building: { is: { organization } } },
      { listing: { is: { orgListings: { some: { org: organization } } } } },
    ]);
  });

  it('distinguishes loading and failure from an empty register', () => {
    expect(render(null)).toContain('aria-busy="true"');
    const error = render(null, 'Access denied');
    expect(error).toContain('Access denied');
    expect(error).toContain('Try again');
    expect(error).not.toMatch(/No meters registered|No purchases yet|Unavailable/);
    const empty = render({ ...overview, meters: [], summary: { ...overview.summary, meterCount: 0, verifiedCount: 0, monitoredCount: 0 } });
    expect(empty).toContain('No meters registered');
    expect(empty).toContain('No pending requests');
    expect(empty).toContain('No purchases yet');
    expect(empty).not.toMatch(/NaN|Infinity|Provider administration/);
  });

  it('searches across hierarchy, meter metadata and DisCo', () => {
    for (const term of ['palm flat 02', 'block B', 'mojec', 'MT-100', 'ikEdc', '002749582']) {
      expect(matchesSearch(meter, term)).toBe(true);
    }
    expect(matchesSearch(meter, 'Block C')).toBe(false);
    expect(matchesSearch({ ...meter, building: { id: 'b2', name: 'Block A' } }, 'Block B')).toBe(false);
    expect(matchesSearch({ ...meter, unit: null, assignmentKind: 'common_area' }, 'common area')).toBe(true);
  });

  it('keeps delayed, unverified and missing details separate from the API attention count', () => {
    expect(matchesStatus(meter, 'attention')).toBe(false);
    expect(matchesStatus({ ...meter, verificationStatus: 'pending' }, 'attention')).toBe(false);
    expect(matchesStatus({ ...meter, verificationStatus: 'failed' }, 'attention')).toBe(true);
    expect(matchesStatus({ ...meter, connectivityStatus: 'offline' }, 'attention')).toBe(true);
    expect(matchesStatus({ ...meter, disco: null }, 'disco')).toBe(true);
    expect(matchesStatus(meter, 'provider')).toBe(true);
    expect(matchesStatus({ ...meter, meterType: 'postpaid', monitoringStatus: 'unavailable' }, 'provider')).toBe(false);
  });

  it('keeps full counts separate from limited rows and never fabricates readings', () => {
    const html = render({ ...overview, limited: true, summary: { ...overview.summary, meterCount: 230 } });
    expect(html).toContain('Estate office');
    expect(html).toContain('230 registered meters');
    expect(html).toContain('latest 1 of 230');
    expect(html).not.toContain('kWh');
    const latestReading = { value: 0, unit: 'kWh', readingType: 'manual', quality: 'manually_entered', source: 'manual_entry', readingAt: order.createdAt, receivedAt: order.createdAt };
    expect(render({ ...overview, meters: [{ ...meter, latestReading }] })).toContain('0 kWh');
  });

  it('resolves a request from a unit option, explains blocked reviews and keeps completed requests read-only', () => {
    const request = { id: 'r1', meterNumber: '1234', disco: null, unitId: 'u1', status: 'pending', createdAt: order.createdAt,
      requestedBy: { fullName: 'Ada Eze' }, reason: 'New installation' };
    const html = render({ ...overview, locations: [{ id: 'u1', kind: 'unit', label: 'Unit A4' }], requests: [request] });
    expect(html).toMatch(/Ada Eze.*Unit A4.*New installation.*Add as unverified meter.*Reject/);
    expect(render({ ...overview, requests: [{ ...request, unitId: null }] })).toContain('No active unit linked');
    expect(render({ ...overview, requests: [{ ...request, status: 'completed' }] })).not.toContain('Add as unverified meter');
  });

  it('does not infer a transaction location from ambiguous meter numbers', () => {
    expect(purchaseLocation([meter], meter.meterNumber)).toBe('Palm Estate · Block B · Flat 02');
    expect(purchaseLocation([meter, { ...meter, id: 'm2', disco: 'EKEDC' }], meter.meterNumber)).toBe('');
    expect(purchaseLocation([meter], 'unlisted')).toBe('');
  });

  it('keeps delivered tokens behind retrieval during an outage and separates failures from reconciliation', () => {
    const delivered = render({ ...overview, transactions: [{ ...order, token: 'PRIVATE' } as ElectricityTransaction] });
    expect(delivered).toContain('Retrieve token');
    expect(delivered).not.toMatch(/PRIVATE|Copy token|Check Remita/);
    const pending = { ...order, vendingStatus: 'reconciliation_required', tokenDeliveryStatus: 'pending' };
    expect(render({ ...overview, transactions: [pending] })).toContain('Check Remita');
    expect(paymentMessage(pending)).not.toContain('Payment confirmed');
    const failed = { ...pending, paymentStatus: 'failed', vendingStatus: 'failed' };
    expect(render({ ...overview, transactions: [failed] })).not.toMatch(/Check Remita|Retrieve token/);
    expect(paymentMessage(failed)).toContain('Payment failed');
  });
});
