import { describe, expect, it, vi } from 'vitest';
import TenantElectricity from '@/app/dashboard/tenant/electricity/TenantElectricity';
import { resultMessage } from '@/app/dashboard/tenant/electricity/Purchases';
import type { ElectricityMeter, ElectricityTransaction, Overview } from '@/components/electricity/client';
import { renderToStaticMarkup } from './render-localized';

const meter: ElectricityMeter = {
  id: 'meter-1', meterNumber: '0045823101', meterType: 'prepaid', disco: 'IKEDC',
  verificationStatus: 'verified', registrationStatus: 'active', monitoringStatus: 'unavailable',
  connectivityStatus: 'unknown', assignmentKind: 'unit', isShared: false, vendingAvailable: true,
  monitoringAvailable: false, unit: { id: 'unit-1', buildingName: 'Test building', unitNumber: '2B' },
  serialNumber: null, model: null, brand: null, purpose: null, lastSuccessfulReading: null,
  registeredAt: null, lastCommunicationAt: null, listing: null, building: null, property: null,
  vendingProvider: null, monitoringProvider: null, latestReading: null,
};

const purchase: ElectricityTransaction = {
  id: 'order', meter, reference: 'ELECTRICITY_order', amount: '1250', fees: 0, currency: 'NGN',
  unitsPurchased: null, paymentStatus: 'paid', vendingStatus: 'successful', tokenDeliveryStatus: 'delivered',
  paymentReference: null, providerReference: null, createdAt: '2026-12-01T05:35:00Z',
};

const overview: Overview = {
  meters: [meter], transactions: [], requests: [], locations: [], limited: false,
  summary: { meterCount: 1, verifiedCount: 1, monitoredCount: 0, attentionCount: 0 },
  services: { vendingAvailable: true, monitoringAvailable: false },
};

function render(data: Overview | null, error = '') {
  const noop = vi.fn();
  return renderToStaticMarkup(<TenantElectricity
    overview={data} loading={!data && !error} syncedAt={null} reload={noop} notice="" error={error}
    notify={noop} openRequest={noop} closeRequest={noop} registration={null} requests={null}
    filteredMeters={data?.meters ?? []} query="" search={noop} status="all" filter={noop} options={null}
  />);
}

describe('tenant electricity', () => {
  it('keeps loading and failure separate from setup', () => {
    expect(render(null)).toContain('aria-busy="true"');
    const html = render(null, 'Connection failed');
    expect(html).toContain('Connection failed');
    expect(html).toContain('Try again');
    expect(html).not.toMatch(/Register meter|No purchases yet|Top-up unavailable/);
  });

  it('describes setup and explains why an unassigned tenant cannot request a meter', () => {
    const html = render({ ...overview, meters: [] });
    expect(html).toMatch(/Register meter.*Validate meter.*Buy electricity/);
    expect(html).toContain('No active unit');
    expect(html).not.toContain('Pay and get token');
  });

  it('offers amounts and copy for a verified meter without inferring usage', () => {
    const html = render(overview);
    expect(html).toContain('Pay and get token');
    expect(html).toContain('₦5,000');
    expect(html).toContain('Copy meter number');
    expect(html).toContain('Test building · 2B');
    expect(html).not.toContain('kWh');
  });

  it.each([{ verificationStatus: 'pending' }, { meterType: 'postpaid' }, { vendingAvailable: false }, { registrationStatus: 'inactive' }])(
    'keeps ineligible meters out of checkout for %o', change => {
      const html = render({ ...overview, meters: [{ ...meter, ...change }] });
      expect(html).not.toContain('Pay and get token');
      if ('verificationStatus' in change) expect(html).toContain('Validate meter');
    },
  );

  it('allows token retrieval and meter requests during a vending outage', () => {
    const html = render({ ...overview, services: { ...overview.services, vendingAvailable: false }, transactions: [purchase] });
    expect(html).toContain('Top-up unavailable');
    expect(html).toContain('Request meter record');
    expect(html).toContain('Retrieve token');
    expect(html).not.toContain('Pay and get token');
  });

  it.each([
    ['awaiting_payment', 'not_initiated', 'pending', 'Check payment', 'Payment pending'],
    ['paid', 'reconciliation_required', 'pending', 'Check Remita', 'Payment received'],
    ['paid', 'successful', 'retrieval_required', 'Check Remita', 'Purchase confirmed'],
    ['failed', 'failed', 'not_available', 'Payment failed', 'Payment failed'],
  ])('separates %s payment, %s vending and %s token', (paymentStatus, vendingStatus, tokenDeliveryStatus, action, message) => {
    const transaction = { ...purchase, paymentStatus, vendingStatus, tokenDeliveryStatus };
    const html = render({ ...overview, transactions: [transaction] });
    expect(html).toContain(action);
    expect(html).not.toContain('Retrieve token');
    expect(resultMessage(transaction)).toContain(message);
    expect(resultMessage(transaction)).not.toContain('token is ready');
  });
});
