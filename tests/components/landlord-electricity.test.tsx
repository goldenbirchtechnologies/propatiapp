import { describe, expect, it, vi } from 'vitest';
import LandlordElectricity from '@/app/dashboard/landlord/electricity/LandlordElectricity';
import { meterFilters } from '@/app/dashboard/landlord/electricity/MeterRegister';
import type { ElectricityMeter, ElectricityTransaction, Overview } from '@/components/electricity/client';
import { matchesSearch } from '@/components/electricity/portfolio';
import { renderToStaticMarkup } from './render-localized';

const meter: ElectricityMeter = {
  id: 'm1', meterNumber: '002749582', meterType: 'prepaid', disco: 'IKEDC', brand: 'Mojec', model: 'MT-100',
  serialNumber: null, purpose: null, registeredAt: null, lastSuccessfulReading: null, lastCommunicationAt: null,
  verificationStatus: 'pending', registrationStatus: 'active', assignmentKind: 'unit', isShared: false,
  property: { id: 'p1', name: 'Palm Estate' }, listing: null, building: { id: 'b1', name: 'Block B' },
  unit: { id: 'u1', buildingName: null, unitNumber: 'Flat 02' }, monitoringStatus: 'active',
  connectivityStatus: 'delayed', vendingProvider: null, latestReading: null,
  monitoringProvider: { id: 'provider1', name: 'Grid Services', code: 'grid', status: 'connected' },
  vendingAvailable: false, monitoringAvailable: true,
};

const overview: Overview = {
  meters: [meter], transactions: [], requests: [], locations: [], limited: false,
  summary: { meterCount: 1, verifiedCount: 0, monitoredCount: 1, attentionCount: 0 },
  services: { vendingAvailable: false, monitoringAvailable: true },
};

const order: ElectricityTransaction = {
  id: 't1', reference: 'ELECTRICITY_order', meter, paymentStatus: 'paid', vendingStatus: 'successful',
  tokenDeliveryStatus: 'delivered', amount: 1650, currency: 'NGN', fees: 0, unitsPurchased: null,
  paymentReference: null, providerReference: null, createdAt: '2026-12-10T12:00:00Z',
};

function render(data: Overview | null, error = '') {
  const noop = vi.fn();
  return renderToStaticMarkup(<LandlordElectricity
    overview={data} loading={!data && !error} error={error} syncedAt={null} reload={noop} notify={noop} notice=""
    registration={{ open: false, saving: false, error: '', show: noop, close: noop, submit: noop }}
  />);
}

describe('landlord electricity workspace', () => {
  it('distinguishes loading, failed and empty overviews without inventing readings or rates', () => {
    expect(render(null)).toContain('Loading electricity workspace');
    const error = render(null, 'Access denied');
    expect(error).toContain('Access denied');
    expect(error).not.toContain('No registered meters');
    const empty = render({ ...overview, meters: [], summary: { ...overview.summary, meterCount: 0, monitoredCount: 0 } });
    expect(empty).toContain('No registered meters');
    expect(empty).toContain('No purchases yet');
    expect(empty).toContain('No pending requests');
    expect(empty).not.toMatch(/NaN|Infinity|kWh|electricity-review/);
  });

  it('matches provider, property and unit names together and distinguishes missing from withheld readings', () => {
    expect(matchesSearch(meter, 'palm grid Flat 02')).toBe(true);
    expect(matchesSearch(meter, 'mojec 00274')).toBe(true);
    expect(matchesSearch(meter, 'block C')).toBe(false);
    expect(meterFilters.pending.test(meter)).toBe(true);
    expect(meterFilters.active.test(meter)).toBe(true);
    expect(meterFilters.delayed.test(meter)).toBe(true);
    expect(meterFilters.missing.test(meter)).toBe(true);
    const reported = { ...meter, lastSuccessfulReading: order.createdAt };
    expect(meterFilters.missing.test(reported)).toBe(false);
    expect(render({ ...overview, meters: [reported] })).toContain('Value unavailable');
    expect(meterFilters.disco.test({ ...meter, disco: '  ' })).toBe(true);
  });

  it('counts overlapping problems separately from the API total and permits manual readings during outages', () => {
    const issue = { ...meter, verificationStatus: 'failed', connectivityStatus: 'offline', disco: null };
    const html = render({ ...overview, meters: [issue], limited: true, summary: { ...overview.summary, meterCount: 310, attentionCount: 3 } });
    expect(html).toContain('310');
    expect(html).toContain('Offline or failed verification');
    expect(html.match(/aria-controls="electricity-meters"/g)).toHaveLength(4);
    expect(html).toContain('Partially available');
    expect(html).toContain('Validate meter');
    expect(html).toContain('Record reading');
    expect(html).not.toContain('Provider administration');
  });

  it('links requests to an exact unit and explains blocked actions', () => {
    const request = { id: 'r1', reason: 'Wrong number', meterNumber: '01876', disco: 'AEDC', status: 'pending', unitId: 'u2',
      createdAt: order.createdAt, requestedBy: { fullName: 'Irene Ahmed' } };
    const html = render({ ...overview, requests: [request, { ...request, id: 'r2', unitId: null }],
      locations: [{ id: 'u2', kind: 'unit', label: 'Garden Court, Flat 4' }] });
    expect(html).toContain('Garden Court, Flat 4');
    expect(html).toContain('Irene Ahmed');
    expect(html).toContain('Wrong number');
    expect(html).toContain('An administrator must review');
    expect(html).toMatch(/disabled="">Add as unverified meter/);
    expect(html).toMatch(/disabled="">Reject/);
    const completed = render({ ...overview, requests: [{ ...request, status: 'approved' }] });
    expect(completed).toContain('Approved');
    expect(completed).not.toContain('Add as unverified meter');
  });

  it('shows distinct payment, vending and delivery states without revealing token data', () => {
    const delivered = { ...order, token: 'SECRET_TOKEN' };
    const html = render({ ...overview, transactions: [
      delivered,
      { ...order, id: 't2', vendingStatus: 'reconciliation_required', tokenDeliveryStatus: 'pending' },
      { ...order, id: 't3', paymentStatus: 'failed', vendingStatus: 'not_initiated', tokenDeliveryStatus: 'not_available' },
    ] });
    expect(html).toContain('ELECTRICITY_order');
    expect(html).toContain('Reconciliation Required');
    expect(html).toContain('Not Available');
    expect(html.match(/Retrieve token/g)).toHaveLength(1);
    expect(html.match(/Check Remita/g)).toHaveLength(1);
    expect(html).not.toMatch(/SECRET_TOKEN|Copy token/);
  });
});
