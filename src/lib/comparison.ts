import { calculateStampDuty } from '@/lib/stamp-duty-rules';

export type EvidenceStatus = 'verified' | 'pending' | 'not_verified' | 'not_submitted' | 'not_provided' | 'not_applicable' | 'failed';
export type ComparisonDocument = { id: string; name: string; type: string; status: EvidenceStatus; uploadedAt: string | null; verifiedAt: string | null; source: string | null; publicUrl?: string | null };
export type ComparisonListing = {
  id: string; title: string; reference: string; address: string; area: string; city: string | null; state: string;
  listingType: string; propertyType: string | null; status: string; price: number; pricePeriod: string | null;
  cautionDeposit: number | null; serviceCharge: number | null; agreementFee: number | null; agencyFee: number | null; stampDuty: number | null;
  bedrooms: number | null; bathrooms: number | null; toilets: number | null; sizeSqm: number | null; floors: number | null;
  furnished: boolean; parkingSpaces: number; amenities: string[]; availableFrom: string | null; publishedAt: string | null; expiresAt: string | null; updatedAt: string;
  minimumStay: number | null; guestsCount: number | null; bedsCount: number | null; houseRules: string[];
  coverImage: string | null; agentName: string | null; ownerName: string | null;
  verification: { status: EvidenceStatus; overallStatus: string | null; reviewedAt: string | null; updatedAt: string | null; documentReviewStatus: EvidenceStatus; titleStatus: EvidenceStatus; identityStatus: EvidenceStatus; inspectionStatus: EvidenceStatus; reviewerName: string | null; documents: ComparisonDocument[] };
  coordinates: { lat: number; lng: number } | null;
};

export const SECTION_NAMES = ['Overview', 'Financials & Payments', 'Legal & Title', 'Physical Specifications', 'Utilities & Infrastructure', 'Tenancy & Lease Conditions', 'Location & Neighbourhood', 'Short-let Details'] as const;
export type ComparisonSection = typeof SECTION_NAMES[number];
export type ComparisonRow = { id: string; label: string; section: ComparisonSection; value: (listing: ComparisonListing) => string; status?: (listing: ComparisonListing) => EvidenceStatus | null; note?: string };
export const missing = 'Not provided';
export const money = (value: number | null | undefined) => value == null || !Number.isFinite(value) ? missing : `₦${value.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`;
export const humanise = (value: string | null | undefined) => value ? value.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : missing;
export const statusLabel = (status: EvidenceStatus) => ({ verified: 'Verified', pending: 'Pending verification', not_verified: 'Not verified', not_submitted: 'Not submitted', not_provided: 'Not provided', not_applicable: 'Not applicable', failed: 'Verification failed' })[status];
export const priceLabel = (l: ComparisonListing) => `${money(l.price)}${l.pricePeriod && l.pricePeriod !== 'total' ? ` / ${l.pricePeriod}` : l.listingType === 'sale' ? ' asking price' : ' · period not provided'}`;
const value = (v: string | number | null | undefined) => v == null || v === '' ? missing : String(v);
const date = (v: string | null | undefined) => v ? new Date(v).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }) : missing;
const docStatus = (l: ComparisonListing, pattern: RegExp) => {
  const docs = l.verification.documents.filter(d => pattern.test(`${d.type} ${d.name}`));
  if (!docs.length) return 'Not available';
  return docs.map(d => `${d.name} · ${statusLabel(d.status)}`).join('; ');
};

export function upfrontCost(l: ComparisonListing): { total: number | null; unknown: string[]; explanation: string } {
  if (l.listingType === 'short_let') return { total: null, unknown: ['stay length', 'booking charges'], explanation: 'Booking total depends on dates and length of stay.' };
  const unknown: string[] = [];
  if (l.listingType === 'sale') unknown.push('conveyance and closing costs');
  const fields: [string, number | null][] = [['security deposit', l.cautionDeposit], ['service charge', l.serviceCharge], ['agreement fee', l.agreementFee], ['agency fee', l.agencyFee]];
  let total = l.price;
  for (const [label, amount] of fields) if (amount == null) unknown.push(label); else total += amount;
  if (l.listingType === 'rent' || l.listingType === 'commercial' || l.listingType === 'share') {
    if (l.stampDuty != null) total += l.stampDuty;
    else if (l.listingType === 'rent' && (l.pricePeriod === 'year' || l.pricePeriod === 'month')) total += calculateStampDuty(l.price * (l.pricePeriod === 'month' ? 12 : 1));
    else unknown.push('stamp duty');
  }
  return { total, unknown, explanation: `Base ${l.listingType === 'sale' ? 'asking price' : `one ${l.pricePeriod || 'unspecified'} period`} plus stated charges${unknown.length ? `; excludes unknown ${unknown.join(', ')}` : ''}.` };
}

export const COMPARISON_ROWS: ComparisonRow[] = [
  { id: 'name', section: 'Overview', label: 'Property name', value: l => l.title },
  { id: 'reference', section: 'Overview', label: 'Reference number', value: l => l.reference },
  { id: 'category', section: 'Overview', label: 'Property category', value: l => `${humanise(l.listingType)} · ${humanise(l.propertyType)}` },
  { id: 'address', section: 'Overview', label: 'Address', value: l => l.address },
  { id: 'listing-status', section: 'Overview', label: 'Listing status', value: l => humanise(l.status) },
  { id: 'availability', section: 'Overview', label: 'Available from', value: l => date(l.availableFrom) },
  { id: 'agent', section: 'Overview', label: 'Managing agent', value: l => value(l.agentName) },
  { id: 'owner', section: 'Overview', label: 'Owner name', value: l => l.ownerName || 'Restricted' },
  { id: 'listed', section: 'Overview', label: 'Date listed', value: l => date(l.publishedAt) },
  { id: 'expires', section: 'Overview', label: 'Listing expires', value: l => date(l.expiresAt) },
  { id: 'updated', section: 'Overview', label: 'Last updated', value: l => date(l.updatedAt) },
  { id: 'price', section: 'Financials & Payments', label: 'Asking price', value: priceLabel },
  { id: 'period', section: 'Financials & Payments', label: 'Pricing frequency', value: l => l.listingType === 'sale' ? 'Total asking price' : humanise(l.pricePeriod) },
  { id: 'deposit', section: 'Financials & Payments', label: 'Security deposit', value: l => money(l.cautionDeposit) },
  { id: 'agency', section: 'Financials & Payments', label: 'Agency fee', value: l => money(l.agencyFee) },
  { id: 'legal-fee', section: 'Financials & Payments', label: 'Agreement or legal fee', value: l => money(l.agreementFee) },
  { id: 'service', section: 'Financials & Payments', label: 'Service charge', value: l => money(l.serviceCharge), note: 'Charge period is not stored on this listing.' },
  { id: 'stamp', section: 'Financials & Payments', label: 'Stamp duty', value: l => l.stampDuty != null ? money(l.stampDuty) : l.listingType === 'rent' && ['year', 'month'].includes(l.pricePeriod || '') ? `${money(calculateStampDuty(l.price * (l.pricePeriod === 'month' ? 12 : 1)))} estimated` : l.listingType === 'short_let' ? 'Not applicable' : missing },
  { id: 'upfront', section: 'Financials & Payments', label: 'Estimated upfront cost', value: l => { const c = upfrontCost(l); return c.total == null ? 'Cannot estimate' : `${money(c.total)}${c.unknown.length ? ' minimum known cost' : ''}`; }, note: 'One price period plus stated fees and applicable estimated stamp duty. Unknown charges are excluded.' },
  { id: 'recurring', section: 'Financials & Payments', label: 'Recurring base cost', value: l => l.listingType === 'sale' ? 'Not applicable' : priceLabel(l) },
  { id: 'overall', section: 'Legal & Title', label: 'Property verification', value: l => statusLabel(l.verification.status), status: l => l.verification.status },
  { id: 'document-review', section: 'Legal & Title', label: 'Property document review', value: l => statusLabel(l.verification.documentReviewStatus), status: l => l.verification.documentReviewStatus },
  { id: 'title', section: 'Legal & Title', label: 'Title document review', value: l => statusLabel(l.verification.titleStatus), status: l => l.verification.titleStatus },
  { id: 'ownership', section: 'Legal & Title', label: 'Ownership documents', value: l => docStatus(l, /ownership|title|deed|certificate|consent/i) },
  { id: 'cofo', section: 'Legal & Title', label: 'Certificate of Occupancy', value: l => docStatus(l, /certificate of occupancy|c of o|cofo/i) },
  { id: 'deed', section: 'Legal & Title', label: 'Deed of Assignment', value: l => docStatus(l, /deed of assignment/i) },
  { id: 'consent', section: 'Legal & Title', label: "Governor's Consent", value: l => docStatus(l, /governor.s consent/i) },
  { id: 'survey', section: 'Legal & Title', label: 'Registered survey plan', value: l => docStatus(l, /survey plan/i) },
  { id: 'registry', section: 'Legal & Title', label: 'Land Registry search', value: l => docStatus(l, /land registry|title search/i) },
  { id: 'inspection', section: 'Legal & Title', label: 'Physical inspection review', value: l => statusLabel(l.verification.inspectionStatus), status: l => l.verification.inspectionStatus },
  { id: 'verified-date', section: 'Legal & Title', label: 'Last verification review', value: l => date(l.verification.reviewedAt) },
  ...['Title registration', 'Encumbrance search', 'Building approval', 'Planning approval', 'Litigation or dispute disclosure'].map((label, i): ComparisonRow => ({ id: `legal-${i}`, section: 'Legal & Title', label, value: () => 'Not available' })),
  { id: 'verification-source', section: 'Legal & Title', label: 'Verification source', value: l => l.verification.documentReviewStatus === 'verified' ? 'PropatiBox property document review' : missing },
  { id: 'supporting-docs', section: 'Legal & Title', label: 'Accessible document references', value: l => l.verification.documents.length ? l.verification.documents.map(d => `${d.name} (${statusLabel(d.status)})`).join('; ') : 'Not available' },
  { id: 'beds', section: 'Physical Specifications', label: 'Bedrooms', value: l => value(l.bedrooms) },
  { id: 'baths', section: 'Physical Specifications', label: 'Bathrooms', value: l => value(l.bathrooms) },
  { id: 'toilets', section: 'Physical Specifications', label: 'Toilets', value: l => value(l.toilets) },
  { id: 'floor-area', section: 'Physical Specifications', label: 'Floor area', value: l => l.sizeSqm == null ? missing : `${l.sizeSqm} m²` },
  { id: 'floors', section: 'Physical Specifications', label: 'Number of floors', value: l => value(l.floors) },
  { id: 'parking', section: 'Physical Specifications', label: 'Parking spaces', value: l => l.parkingSpaces > 0 ? value(l.parkingSpaces) : missing },
  { id: 'furnished', section: 'Physical Specifications', label: 'Furnishing', value: l => l.furnished ? 'Furnished' : missing },
  { id: 'amenities', section: 'Physical Specifications', label: 'Amenities', value: l => l.amenities.length ? l.amenities.join(', ') : missing },
  ...['Land size', 'Building condition', 'Construction year', 'Finishing', 'Accessibility', 'Floor plan'].map((label, i): ComparisonRow => ({ id: `physical-${i}`, section: 'Physical Specifications', label, value: () => missing })),
  ...['Electricity supply', 'Grid availability', 'Generator capacity', 'Solar installation', 'Inverter capacity', 'Water source', 'Water storage', 'Water purification', 'Drainage', 'Sewage', 'Waste disposal', 'Internet availability', 'Road access', 'Security infrastructure'].map((label, i): ComparisonRow => ({ id: `utility-${i}`, section: 'Utilities & Infrastructure', label, value: () => missing })),
  ...['Lease duration', 'Commencement date', 'Expiration date', 'Renewal conditions', 'Rent escalation', 'Notice requirements', 'Maintenance responsibility', 'Subletting', 'Guest policy', 'Permitted use', 'Refund conditions', 'Handover conditions', 'Inventory checklist', 'Utility responsibility', 'Default and termination conditions'].map((label, i): ComparisonRow => ({ id: `tenancy-${i}`, section: 'Tenancy & Lease Conditions', label, value: l => ['sale','short_let'].includes(l.listingType) ? 'Not applicable' : missing })),
  { id: 'location', section: 'Location & Neighbourhood', label: 'Complete address', value: l => l.address },
  { id: 'state', section: 'Location & Neighbourhood', label: 'State', value: l => l.state },
  { id: 'city', section: 'Location & Neighbourhood', label: 'City', value: l => value(l.city) },
  { id: 'district', section: 'Location & Neighbourhood', label: 'Area or district', value: l => value(l.area) },
  { id: 'lga', section: 'Location & Neighbourhood', label: 'Local government area', value: () => missing },
  { id: 'gps', section: 'Location & Neighbourhood', label: 'GPS coordinates', value: l => l.coordinates ? `${l.coordinates.lat}, ${l.coordinates.lng}` : missing },
  ...['Road accessibility', 'Nearby hospitals', 'Nearby schools', 'Nearby banks', 'Shopping centres', 'Public transport', 'Travel time', 'Flood risk'].map((label, i): ComparisonRow => ({ id: `nearby-${i}`, section: 'Location & Neighbourhood', label, value: () => missing })),
  { id: 'nightly', section: 'Short-let Details', label: 'Nightly rate', value: l => l.listingType !== 'short_let' ? 'Not applicable' : l.pricePeriod === 'night' ? priceLabel(l) : missing },
  { id: 'shortlet-deposit', section: 'Short-let Details', label: 'Security deposit', value: l => l.listingType !== 'short_let' ? 'Not applicable' : money(l.cautionDeposit) },
  { id: 'min-stay', section: 'Short-let Details', label: 'Minimum stay', value: l => l.listingType !== 'short_let' ? 'Not applicable' : l.minimumStay == null ? missing : `${l.minimumStay} nights` },
  { id: 'guests', section: 'Short-let Details', label: 'Guest capacity', value: l => l.listingType !== 'short_let' ? 'Not applicable' : value(l.guestsCount) },
  ...['Weekly rate', 'Monthly rate', 'Maximum stay', 'Check-in time', 'Check-out time', 'Cleaning fee', 'Cancellation policy', 'Availability calendar'].map((label, i): ComparisonRow => ({ id: `shortlet-${i}`, section: 'Short-let Details', label, value: l => l.listingType !== 'short_let' ? 'Not applicable' : missing })),
  { id: 'shortlet-amenities', section: 'Short-let Details', label: 'Included amenities', value: l => l.listingType !== 'short_let' ? 'Not applicable' : l.amenities.length ? l.amenities.join(', ') : missing },
  { id: 'house-rules', section: 'Short-let Details', label: 'House rules', value: l => l.listingType !== 'short_let' ? 'Not applicable' : l.houseRules.length ? l.houseRules.join(', ') : missing },
];

export function isUnavailable(value: string) { return ['Not provided', 'Not submitted', 'Not applicable', 'Not available', 'Cannot estimate'].includes(value); }
export function rowDiffers(values: string[]) { return values.length > 1 && (values.some(isUnavailable) || new Set(values).size > 1); }
