import type { ElectricityMeter as Meter, PaymentResult } from '@/components/electricity/client';

export function hierarchy(meter: Meter) {
  const estate = meter.property?.name || meter.listing?.title || meter.listing?.address;
  const building = meter.building?.name || meter.unit?.buildingName;
  const common = meter.assignmentKind === 'common_area' || (building && !meter.unit);
  const space = meter.unit?.unitNumber || (common ? 'Common area' : '');
  return [estate, building, space].filter((part): part is string => Boolean(part));
}

export function matchesSearch(meter: Meter, query: string) {
  const terms = query.trim().toLowerCase().split(/\s+/);
  const haystack = [
    meter.meterNumber, meter.brand, meter.model, meter.disco, meter.serialNumber, meter.purpose,
    meter.listing?.title, meter.listing?.address, meter.unit?.buildingName, ...hierarchy(meter),
    meter.vendingProvider?.name, meter.monitoringProvider?.name, meter.isShared && 'shared',
  ].filter(Boolean).join(' ').toLowerCase();
  // In "Block B", the second term identifies the block, not the B in "Block".
  if (haystack.includes(query.trim().toLowerCase())) return true;
  const words = haystack.split(/\s+/);
  return terms.every(term => term.length === 1 ? words.includes(term) : haystack.includes(term));
}

// Transactions expose only a number. The same number can exist at two DisCos.
export function purchaseLocation(meters: Meter[], number: string) {
  const matches = meters.filter(meter => meter.meterNumber === number);
  return matches.length === 1 ? hierarchy(matches[0]).join(' · ') : '';
}

export function paymentMessage(result: PaymentResult) {
  if (result.paymentStatus !== 'paid') {
    if (['failed', 'refunded', 'reversed'].includes(result.paymentStatus)) return 'Payment ' + result.paymentStatus + '.';
    return 'Payment pending. Check the purchase before paying again.';
  }
  if (result.tokenDeliveryStatus === 'delivered') return 'Payment confirmed. Retrieve your token in Electricity purchases.';
  if (result.vendingStatus === 'failed') return 'Payment received, but vending failed. Check Remita before paying again.';
  return 'Payment received. Check Remita for token delivery before paying again.';
}
