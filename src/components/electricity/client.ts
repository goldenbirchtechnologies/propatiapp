type LocationKind = 'listing' | 'unit' | 'building' | 'property';
type ElectricityLocation = { id: string; kind: LocationKind; label: string };
type LatestReading = {
  value: number;
  unit: string;
  readingType: string;
  quality: string;
  source: string;
  readingAt: string;
  receivedAt: string;
};
export type ElectricityMeter = {
  id: string;
  meterNumber: string;
  serialNumber: string | null;
  brand: string | null;
  model: string | null;
  meterType: string;
  disco: string | null;
  assignmentKind: string;
  purpose: string | null;
  isShared: boolean;
  registrationStatus: string;
  verificationStatus: string;
  monitoringStatus: string;
  connectivityStatus: string;
  registeredAt: string | null;
  lastSuccessfulReading: string | null;
  lastCommunicationAt: string | null;
  property: { id: string; name: string } | null;
  listing: { id: string; title: string; address: string } | null;
  building: { id: string; name: string } | null;
  unit: { id: string; unitNumber: string; buildingName: string | null } | null;
  vendingProvider: { id: string; name: string; code: string; status: string } | null;
  monitoringProvider: { id: string; name: string; code: string; status: string } | null;
  latestReading: LatestReading | null;
  vendingAvailable: boolean;
  monitoringAvailable: boolean;
};
export type ElectricityTransaction = {
  id: string;
  reference: string;
  meter: { meterNumber: string };
  amount: string | number;
  fees: string | number;
  currency: string;
  unitsPurchased: string | number | null;
  paymentStatus: string;
  vendingStatus: string;
  tokenDeliveryStatus: string;
  paymentReference: string | null;
  providerReference: string | null;
  createdAt: string;
};
type MeterRequest = { id: string; meterNumber: string; disco: string | null; reason: string | null; status: string; unitId: string | null; createdAt: string; requestedBy?: { fullName: string } };
export type Overview = {
  meters: ElectricityMeter[];
  transactions: ElectricityTransaction[];
  requests: MeterRequest[];
  locations: ElectricityLocation[];
  summary: { meterCount: number; verifiedCount: number; monitoredCount: number; attentionCount: number };
  services: { vendingAvailable: boolean; monitoringAvailable: boolean };
  limited: boolean;
};

export const readingQualityLabel: Record<string, string> = {
  live: 'Live reading',
  recently_updated: 'Recently updated',
  historical: 'Historical reading',
  delayed: 'Delayed reading',
  estimated: 'Estimated reading',
  manually_entered: 'Manually entered',
};

export const remitaDiscoOptions = [
  ['ekedc', 'Eko Electricity (EKEDC)'],
  ['ikedc', 'Ikeja Electric (IKEDC)'],
  ['ibedc', 'Ibadan Electricity (IBEDC)'],
  ['eedc', 'Enugu Electricity (EEDC)'],
  ['phed', 'Port Harcourt Electricity (PHED)'],
  ['cie', 'CIE'],
  ['kaedc', 'Kaduna Electric (KAEDCO)'],
  ['aedc', 'Abuja Electricity (AEDC)'],
  ['kedco', 'Kano Electricity (KEDCO)'],
  ['jedco', 'Jos Electricity (JED)'],
  ['spark_meter', 'Spark Meter'],
  ['apl', 'Aba Power (APLE)'],
  ['bedc', 'Benin Electricity (BEDC)'],
] as const;

export function formattedDate(value: string | null | undefined) {
  if (!value) return 'Not reported';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not reported';
  return new Intl.DateTimeFormat('en-NG', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function readableStatus(value: string) {
  return value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function locationLabel(meter: ElectricityMeter) {
  if (meter.unit) return `${meter.unit.buildingName ? `${meter.unit.buildingName} · ` : ''}${meter.unit.unitNumber}`;
  if (meter.building) return `${meter.building.name} · common area`;
  return meter.property?.name || meter.listing?.title || meter.listing?.address || 'Property not linked';
}

export function canVend(meter: ElectricityMeter) {
  return meter.verificationStatus === 'verified' && meter.meterType === 'prepaid' && meter.vendingAvailable;
}

async function request(path: string, options: RequestInit, message: string) {
  const response = await fetch('/api/electricity/' + path, options);
  const json = await response.json();
  if (!response.ok) throw new Error(json.error || message);
  return json;
}

export async function validatePrepaidMeter(meterId: string, disco: string) {
  await request(`meters/${meterId}/validate`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(disco ? { disco } : {}),
  }, 'Unable to validate meter');
}

export async function recordReading(meterId: string, form: FormData) {
  const result = await request(`meters/${meterId}/readings`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ value: form.get('value'), type: form.get('type'), note: form.get('note') }),
  }, 'Unable to record reading');
  return result.data as LatestReading;
}

export async function reviewRequest(id: string, status: 'approved' | 'rejected') {
  await request(`requests/${id}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  }, 'Unable to review request');
}

export function purchaseKey() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
}

export async function startPurchase(meterId: string, amount: string, idempotencyKey: string) {
  const json = await request('purchases', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ meterId, amount, idempotencyKey }),
  }, 'Unable to start electricity payment');
  return json.authorizationUrl as string | null;
}

export type PaymentResult = Pick<ElectricityTransaction, 'id' | 'paymentStatus' | 'vendingStatus' | 'tokenDeliveryStatus'>;

export async function verifyPurchase(reference: string): Promise<PaymentResult> {
  const json = await request(`purchases/verify?reference=${encodeURIComponent(reference)}`,
    { cache: 'no-store' }, 'Unable to verify electricity payment');
  return json.data;
}

export async function checkVend(transactionId: string): Promise<PaymentResult> {
  const json = await request(`transactions/${transactionId}/reconcile`,
    { method: 'POST' }, 'Unable to reconcile transaction');
  return json.data;
}

export async function retrieveToken(transactionId: string): Promise<string> {
  const json = await request(`transactions/${transactionId}/token`,
    { cache: 'no-store' }, 'Token is not available');
  if (!json.data?.token) throw new Error('Token is not available yet');
  return json.data.token;
}
