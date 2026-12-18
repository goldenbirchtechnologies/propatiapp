import type { ElectricityMeter as Meter } from '@/components/electricity/client';
export { hierarchy, matchesSearch, purchaseLocation, paymentMessage } from '@/components/electricity/portfolio';

export const connections = {
  online: 'Online', delayed: 'Delayed', offline: 'Offline', unknown: 'Unreported',
} as const;

export function connection(meter: Meter) {
  const status = meter.connectivityStatus;
  return status === 'online' || status === 'delayed' || status === 'offline' ? status : 'unknown';
}

export const filters = {
  all: 'All statuses',
  attention: 'Needs attention',
  verified: 'Verified',
  unverified: 'Unverified',
  pending: 'Pending verification',
  active: 'Monitoring active',
  failed: 'Failed',
  ...connections,
  disco: 'Missing DisCo',
  provider: 'Missing provider',
} as const;
export type Filter = keyof typeof filters;
export const initialFilters = { status: 'all' as Filter, query: '', assignment: 'all', page: 0 };

export function matchesStatus(meter: Meter, filter: Filter) {
  switch (filter) {
    case 'all': return true;
    // Match the overview count, including a meter with both problems only once.
    case 'attention': return meter.verificationStatus === 'failed' || connection(meter) === 'offline';
    case 'unverified': return meter.verificationStatus !== 'verified';
    case 'verified':
    case 'pending': return meter.verificationStatus === filter;
    case 'failed': return meter.verificationStatus === 'failed' || meter.monitoringStatus === 'failed';
    case 'active': return meter.monitoringStatus === 'active';
    case 'disco': return !meter.disco?.trim();
    case 'provider':
      return (meter.meterType === 'prepaid' && !meter.vendingProvider) ||
        (meter.monitoringStatus === 'active' && !meter.monitoringProvider);
    default: return connection(meter) === filter;
  }
}
