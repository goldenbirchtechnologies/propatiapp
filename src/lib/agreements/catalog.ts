export type AgreementCategoryId =
  | 'tenancy'
  | 'short_let'
  | 'agency'
  | 'sales'
  | 'supporting';

export type AgreementClassification = 'contractual' | 'transaction' | 'supporting';

export type AgreementApprovalRoute =
  | 'none'
  | 'review'
  | 'legal'
  | 'owner'
  | 'company';

export type AgreementWorkflowStatus =
  | 'draft'
  | 'uploading'
  | 'processing_ocr'
  | 'extraction_review'
  | 'pending_review'
  | 'pending_legal_review'
  | 'pending_owner_approval'
  | 'pending_company_approval'
  | 'approved'
  | 'issued'
  | 'awaiting_signature'
  | 'partially_signed'
  | 'executed'
  | 'rejected'
  | 'cancelled'
  | 'expired'
  | 'superseded';

export type AgreementBaseType = 'rental' | 'sale' | 'short_let' | 'share';

export type AgreementFieldKind =
  | 'text'
  | 'textarea'
  | 'date'
  | 'datetime-local'
  | 'number'
  | 'email'
  | 'tel';

export interface AgreementDetailField {
  id: string;
  label: string;
  kind?: AgreementFieldKind;
  placeholder?: string;
  help?: string;
  required?: boolean;
}

export interface AgreementTypeDefinition {
  id: string;
  label: string;
  category: AgreementCategoryId;
  classification: AgreementClassification;
  baseType: AgreementBaseType;
  transactionType: string;
  description: string;
  approvalRoute: AgreementApprovalRoute;
  mayIssueWithinMandate: boolean;
  signatureRoles: string[];
  fields: AgreementDetailField[];
}

export interface AgreementCategoryDefinition {
  id: AgreementCategoryId;
  label: string;
  shortLabel: string;
  description: string;
  classification: AgreementClassification;
}

export const AGREEMENT_CATEGORIES: AgreementCategoryDefinition[] = [
  {
    id: 'tenancy',
    label: 'Tenancy & residential leasing',
    shortLabel: 'Tenancy',
    description: 'Tenancies, leases, renewals, addenda and surrender documents.',
    classification: 'contractual',
  },
  {
    id: 'short_let',
    label: 'Short-let agreements',
    shortLabel: 'Short-let',
    description: 'Booking, stay, house-rule and damage agreements for guest stays.',
    classification: 'contractual',
  },
  {
    id: 'agency',
    label: 'Agency & property management',
    shortLabel: 'Agency',
    description: 'Mandates, management scopes, commission terms and appointments.',
    classification: 'contractual',
  },
  {
    id: 'sales',
    label: 'Sales & purchase',
    shortLabel: 'Sales',
    description: 'Offers, letters of intent, reservation and sale documents.',
    classification: 'transaction',
  },
  {
    id: 'supporting',
    label: 'Property supporting documents',
    shortLabel: 'Supporting',
    description: 'Reports, acknowledgements and handover records linked to a transaction.',
    classification: 'supporting',
  },
];

const tenancyFields: AgreementDetailField[] = [
  { id: 'rentAmount', label: 'Rent / consideration', kind: 'number', placeholder: '0.00', required: true },
  { id: 'rentPeriod', label: 'Payment frequency', placeholder: 'Monthly, quarterly or annually', required: true },
  { id: 'securityDeposit', label: 'Security / caution deposit', kind: 'number', placeholder: '0.00' },
  { id: 'serviceCharge', label: 'Service charge', kind: 'number', placeholder: '0.00' },
  { id: 'commencementDate', label: 'Commencement date', kind: 'date', required: true },
  { id: 'expirationDate', label: 'Expiration date', kind: 'date', required: true },
  { id: 'noticePeriodDays', label: 'Notice period (days)', kind: 'number', placeholder: '30' },
  { id: 'renewalTerms', label: 'Renewal terms', kind: 'textarea', placeholder: 'How renewal, rent review and notice apply.' },
  { id: 'terminationTerms', label: 'Termination terms', kind: 'textarea', placeholder: 'Grounds and notice for termination or surrender.' },
];

const shortLetFields: AgreementDetailField[] = [
  { id: 'bookingReference', label: 'Booking reference', required: true },
  { id: 'checkIn', label: 'Check-in date and time', kind: 'datetime-local', required: true },
  { id: 'checkOut', label: 'Check-out date and time', kind: 'datetime-local', required: true },
  { id: 'occupants', label: 'Number of occupants', kind: 'number', placeholder: '1' },
  { id: 'nightlyRate', label: 'Booking rate', kind: 'number', placeholder: '0.00', required: true },
  { id: 'amountPaid', label: 'Amount paid', kind: 'number', placeholder: '0.00' },
  { id: 'outstandingBalance', label: 'Outstanding balance', kind: 'number', placeholder: '0.00' },
  { id: 'damageDeposit', label: 'Damage deposit', kind: 'number', placeholder: '0.00' },
  { id: 'cleaningFee', label: 'Cleaning fee', kind: 'number', placeholder: '0.00' },
  { id: 'cancellationPolicy', label: 'Cancellation and refund policy', kind: 'textarea' },
  { id: 'houseRules', label: 'House rules and guest responsibilities', kind: 'textarea' },
  { id: 'checkInInstructions', label: 'Check-in instructions', kind: 'textarea' },
  { id: 'damageLiability', label: 'Damage and liability conditions', kind: 'textarea' },
  { id: 'extensionTerms', label: 'Extension terms', kind: 'textarea' },
];

const agencyFields: AgreementDetailField[] = [
  { id: 'scopeOfServices', label: 'Scope of services', kind: 'textarea', required: true, placeholder: 'Marketing, viewings, tenant screening, rent collection, maintenance coordination.' },
  { id: 'commissionTerms', label: 'Commission and fee terms', kind: 'textarea', required: true, placeholder: 'Rate, basis of calculation and payment timing.' },
  { id: 'managementResponsibilities', label: 'Management responsibilities', kind: 'textarea', placeholder: 'Responsibilities for the owner, agency and property manager.' },
  { id: 'commencementDate', label: 'Commencement date', kind: 'date', required: true },
  { id: 'expirationDate', label: 'Expiration date', kind: 'date' },
  { id: 'noticePeriodDays', label: 'Termination notice (days)', kind: 'number', placeholder: '30' },
  { id: 'terminationTerms', label: 'Termination conditions', kind: 'textarea' },
];

const salesFields: AgreementDetailField[] = [
  { id: 'purchasePrice', label: 'Purchase / offer amount', kind: 'number', placeholder: '0.00', required: true },
  { id: 'reservationDeposit', label: 'Reservation or deposit amount', kind: 'number', placeholder: '0.00' },
  { id: 'paymentTerms', label: 'Payment terms', kind: 'textarea', placeholder: 'Deposit, balance and completion timetable.' },
  { id: 'completionDate', label: 'Target completion date', kind: 'date' },
  { id: 'conditionsPrecedent', label: 'Conditions and due diligence', kind: 'textarea' },
  { id: 'completionRequirements', label: 'Completion requirements', kind: 'textarea' },
  { id: 'terminationTerms', label: 'Termination and forfeiture terms', kind: 'textarea' },
];

const supportingFields: AgreementDetailField[] = [
  { id: 'recordDate', label: 'Record date', kind: 'date', required: true },
  { id: 'recordedBy', label: 'Recorded by', required: true },
  { id: 'conditionSummary', label: 'Condition / inspection summary', kind: 'textarea' },
  { id: 'itemsOrKeys', label: 'Inventory items, keys or access devices', kind: 'textarea' },
  { id: 'acknowledgement', label: 'Acknowledgement wording', kind: 'textarea' },
  { id: 'linkedRecord', label: 'Linked agreement or transaction reference' },
];

const categoryFields: Record<AgreementCategoryId, AgreementDetailField[]> = {
  tenancy: tenancyFields,
  short_let: shortLetFields,
  agency: agencyFields,
  sales: salesFields,
  supporting: supportingFields,
};

type TypeSeed = Omit<AgreementTypeDefinition, 'fields'> & {
  fields?: AgreementDetailField[];
};

function type(seed: TypeSeed): AgreementTypeDefinition {
  return {
    ...seed,
    fields: seed.fields ?? categoryFields[seed.category],
  };
}

export const AGREEMENT_TYPES: AgreementTypeDefinition[] = [
  type({
    id: 'tenancy_agreement',
    label: 'Tenancy Agreement',
    category: 'tenancy',
    classification: 'contractual',
    baseType: 'rental',
    transactionType: 'tenancy',
    description: 'Residential occupation, rent, deposit and landlord obligations.',
    approvalRoute: 'review',
    mayIssueWithinMandate: false,
    signatureRoles: ['Landlord / property owner', 'Tenant / renter'],
  }),
  type({
    id: 'residential_lease',
    label: 'Residential Lease Agreement',
    category: 'tenancy',
    classification: 'contractual',
    baseType: 'rental',
    transactionType: 'lease',
    description: 'A longer-form residential lease with defined renewal rights.',
    approvalRoute: 'review',
    mayIssueWithinMandate: false,
    signatureRoles: ['Landlord / property owner', 'Tenant / renter'],
  }),
  type({
    id: 'tenancy_renewal',
    label: 'Tenancy Renewal Agreement',
    category: 'tenancy',
    classification: 'contractual',
    baseType: 'rental',
    transactionType: 'tenancy',
    description: 'Renew an existing tenancy and record revised terms.',
    approvalRoute: 'review',
    mayIssueWithinMandate: false,
    signatureRoles: ['Landlord / property owner', 'Tenant / renter'],
  }),
  type({
    id: 'rent_review',
    label: 'Rent Review Agreement',
    category: 'tenancy',
    classification: 'contractual',
    baseType: 'rental',
    transactionType: 'tenancy',
    description: 'Record a rent adjustment and the date it takes effect.',
    approvalRoute: 'review',
    mayIssueWithinMandate: false,
    signatureRoles: ['Landlord / property owner', 'Tenant / renter'],
  }),
  type({
    id: 'tenancy_addendum',
    label: 'Tenancy Addendum',
    category: 'tenancy',
    classification: 'contractual',
    baseType: 'rental',
    transactionType: 'tenancy',
    description: 'Amend or add to an existing tenancy without replacing it.',
    approvalRoute: 'review',
    mayIssueWithinMandate: false,
    signatureRoles: ['Landlord / property owner', 'Tenant / renter'],
  }),
  type({
    id: 'tenancy_termination',
    label: 'Tenancy Termination Agreement',
    category: 'tenancy',
    classification: 'contractual',
    baseType: 'rental',
    transactionType: 'tenancy',
    description: 'End an existing tenancy on agreed terms.',
    approvalRoute: 'review',
    mayIssueWithinMandate: false,
    signatureRoles: ['Landlord / property owner', 'Tenant / renter'],
  }),
  type({
    id: 'tenancy_surrender',
    label: 'Surrender of Tenancy Agreement',
    category: 'tenancy',
    classification: 'contractual',
    baseType: 'rental',
    transactionType: 'tenancy',
    description: 'Record the tenant surrender and hand-back of the property.',
    approvalRoute: 'review',
    mayIssueWithinMandate: false,
    signatureRoles: ['Landlord / property owner', 'Tenant / renter'],
  }),
  type({
    id: 'guarantor_agreement',
    label: 'Guarantor Agreement',
    category: 'tenancy',
    classification: 'contractual',
    baseType: 'rental',
    transactionType: 'tenancy',
    description: 'Record a guarantor commitment for a tenancy or payment obligation.',
    approvalRoute: 'review',
    mayIssueWithinMandate: false,
    signatureRoles: ['Landlord / property owner', 'Tenant / renter', 'Guarantor'],
  }),
  type({
    id: 'shortlet_booking',
    label: 'Short-let Booking Agreement',
    category: 'short_let',
    classification: 'contractual',
    baseType: 'short_let',
    transactionType: 'short_let',
    description: 'Booking terms for a short accommodation stay.',
    approvalRoute: 'none',
    mayIssueWithinMandate: true,
    signatureRoles: ['Property owner / operator', 'Guest'],
  }),
  type({
    id: 'shortlet_accommodation',
    label: 'Short-let Accommodation Agreement',
    category: 'short_let',
    classification: 'contractual',
    baseType: 'short_let',
    transactionType: 'short_let',
    description: 'Full accommodation terms for a serviced short stay.',
    approvalRoute: 'none',
    mayIssueWithinMandate: true,
    signatureRoles: ['Property owner / operator', 'Guest'],
  }),
  type({
    id: 'shortlet_reservation',
    label: 'Short-let Reservation Agreement',
    category: 'short_let',
    classification: 'transaction',
    baseType: 'short_let',
    transactionType: 'short_let',
    description: 'Confirm dates, payment and hold conditions for a reservation.',
    approvalRoute: 'none',
    mayIssueWithinMandate: true,
    signatureRoles: ['Property owner / operator', 'Guest'],
  }),
  type({
    id: 'shortlet_extension',
    label: 'Short-let Extension Agreement',
    category: 'short_let',
    classification: 'contractual',
    baseType: 'short_let',
    transactionType: 'short_let',
    description: 'Extend an existing guest stay and its payment terms.',
    approvalRoute: 'none',
    mayIssueWithinMandate: true,
    signatureRoles: ['Property owner / operator', 'Guest'],
  }),
  type({
    id: 'shortlet_cancellation',
    label: 'Short-let Cancellation Agreement',
    category: 'short_let',
    classification: 'contractual',
    baseType: 'short_let',
    transactionType: 'short_let',
    description: 'Record cancellation, refund and outstanding charges.',
    approvalRoute: 'none',
    mayIssueWithinMandate: true,
    signatureRoles: ['Property owner / operator', 'Guest'],
  }),
  type({
    id: 'shortlet_house_rules',
    label: 'Short-let House Rules and Guest Policy',
    category: 'short_let',
    classification: 'supporting',
    baseType: 'short_let',
    transactionType: 'short_let',
    description: 'Guest conduct, access and property-care policy.',
    approvalRoute: 'none',
    mayIssueWithinMandate: true,
    signatureRoles: ['Property owner / operator', 'Guest'],
  }),
  type({
    id: 'shortlet_checkin',
    label: 'Short-let Check-in / Check-out Agreement',
    category: 'short_let',
    classification: 'supporting',
    baseType: 'short_let',
    transactionType: 'short_let',
    description: 'Arrival, departure and hand-back requirements.',
    approvalRoute: 'none',
    mayIssueWithinMandate: true,
    signatureRoles: ['Property owner / operator', 'Guest'],
  }),
  type({
    id: 'shortlet_damage_deposit',
    label: 'Short-let Damage Deposit Agreement',
    category: 'short_let',
    classification: 'contractual',
    baseType: 'short_let',
    transactionType: 'short_let',
    description: 'Damage deposit, deductions and refund conditions.',
    approvalRoute: 'none',
    mayIssueWithinMandate: true,
    signatureRoles: ['Property owner / operator', 'Guest'],
  }),
  type({
    id: 'agency_agreement',
    label: 'Agency Agreement',
    category: 'agency',
    classification: 'contractual',
    baseType: 'rental',
    transactionType: 'agency',
    description: 'Appoint an agency and define its authority and fees.',
    approvalRoute: 'owner',
    mayIssueWithinMandate: false,
    signatureRoles: ['Property owner', 'Agency'],
  }),
  type({
    id: 'property_management',
    label: 'Property Management Agreement',
    category: 'agency',
    classification: 'contractual',
    baseType: 'rental',
    transactionType: 'property_management',
    description: 'Define property management scope, fees and reporting.',
    approvalRoute: 'owner',
    mayIssueWithinMandate: false,
    signatureRoles: ['Property owner', 'Property manager / agency'],
  }),
  type({
    id: 'exclusive_agency',
    label: 'Exclusive Agency Agreement',
    category: 'agency',
    classification: 'contractual',
    baseType: 'sale',
    transactionType: 'agency',
    description: 'Grant exclusive marketing and transaction authority.',
    approvalRoute: 'owner',
    mayIssueWithinMandate: false,
    signatureRoles: ['Property owner', 'Agency'],
  }),
  type({
    id: 'non_exclusive_agency',
    label: 'Non-Exclusive Agency Agreement',
    category: 'agency',
    classification: 'contractual',
    baseType: 'sale',
    transactionType: 'agency',
    description: 'Appoint an agency without exclusivity.',
    approvalRoute: 'owner',
    mayIssueWithinMandate: false,
    signatureRoles: ['Property owner', 'Agency'],
  }),
  type({
    id: 'commission_agreement',
    label: 'Commission Agreement',
    category: 'agency',
    classification: 'contractual',
    baseType: 'sale',
    transactionType: 'commission',
    description: 'Record commission entitlement, calculation and payment.',
    approvalRoute: 'company',
    mayIssueWithinMandate: false,
    signatureRoles: ['Property owner / principal', 'Agency'],
  }),
  type({
    id: 'agent_appointment',
    label: 'Agent Appointment Agreement',
    category: 'agency',
    classification: 'contractual',
    baseType: 'rental',
    transactionType: 'agency',
    description: 'Appoint an individual agent and define delegated duties.',
    approvalRoute: 'company',
    mayIssueWithinMandate: false,
    signatureRoles: ['Agency or principal', 'Appointed agent'],
  }),
  type({
    id: 'agency_termination',
    label: 'Agency Termination Agreement',
    category: 'agency',
    classification: 'contractual',
    baseType: 'rental',
    transactionType: 'agency',
    description: 'End an agency or management relationship.',
    approvalRoute: 'owner',
    mayIssueWithinMandate: false,
    signatureRoles: ['Property owner', 'Agency / property manager'],
  }),
  type({
    id: 'property_sale',
    label: 'Property Sale Agreement',
    category: 'sales',
    classification: 'contractual',
    baseType: 'sale',
    transactionType: 'sale',
    description: 'Principal sale terms, title and completion obligations.',
    approvalRoute: 'legal',
    mayIssueWithinMandate: false,
    signatureRoles: ['Seller', 'Buyer'],
  }),
  type({
    id: 'property_purchase',
    label: 'Property Purchase Agreement',
    category: 'sales',
    classification: 'contractual',
    baseType: 'sale',
    transactionType: 'buy',
    description: 'Buyer-side purchase terms and completion conditions.',
    approvalRoute: 'legal',
    mayIssueWithinMandate: false,
    signatureRoles: ['Seller', 'Buyer'],
  }),
  type({
    id: 'offer_letter',
    label: 'Offer Letter',
    category: 'sales',
    classification: 'transaction',
    baseType: 'sale',
    transactionType: 'sell',
    description: 'Invite or acknowledge an offer on a property.',
    approvalRoute: 'review',
    mayIssueWithinMandate: true,
    signatureRoles: ['Seller or authorised representative', 'Buyer'],
  }),
  type({
    id: 'letter_of_intent',
    label: 'Letter of Intent (LOI)',
    category: 'sales',
    classification: 'transaction',
    baseType: 'sale',
    transactionType: 'buy',
    description: 'Record non-binding intention before detailed documents.',
    approvalRoute: 'legal',
    mayIssueWithinMandate: false,
    signatureRoles: ['Seller', 'Buyer'],
  }),
  type({
    id: 'mou',
    label: 'Memorandum of Understanding',
    category: 'sales',
    classification: 'transaction',
    baseType: 'sale',
    transactionType: 'sale',
    description: 'Document mutual intent, roles and next steps.',
    approvalRoute: 'legal',
    mayIssueWithinMandate: false,
    signatureRoles: ['Party A', 'Party B'],
  }),
  type({
    id: 'reservation_agreement',
    label: 'Reservation Agreement',
    category: 'sales',
    classification: 'transaction',
    baseType: 'sale',
    transactionType: 'buy',
    description: 'Hold a property or offer under stated conditions.',
    approvalRoute: 'review',
    mayIssueWithinMandate: false,
    signatureRoles: ['Seller', 'Buyer'],
  }),
  type({
    id: 'sale_addendum',
    label: 'Sale Addendum',
    category: 'sales',
    classification: 'contractual',
    baseType: 'sale',
    transactionType: 'sale',
    description: 'Amend an existing sale or purchase agreement.',
    approvalRoute: 'legal',
    mayIssueWithinMandate: false,
    signatureRoles: ['Seller', 'Buyer'],
  }),
  type({
    id: 'sales_termination',
    label: 'Sales Termination Agreement',
    category: 'sales',
    classification: 'contractual',
    baseType: 'sale',
    transactionType: 'sale',
    description: 'End a sale transaction and record settlement.',
    approvalRoute: 'legal',
    mayIssueWithinMandate: false,
    signatureRoles: ['Seller', 'Buyer'],
  }),
  type({
    id: 'property_inspection',
    label: 'Property Inspection Report',
    category: 'supporting',
    classification: 'supporting',
    baseType: 'rental',
    transactionType: 'inspection',
    description: 'Record visible property condition and inspection findings.',
    approvalRoute: 'none',
    mayIssueWithinMandate: true,
    signatureRoles: ['Inspector', 'Property owner or representative'],
  }),
  type({
    id: 'property_inventory',
    label: 'Property Inventory Report',
    category: 'supporting',
    classification: 'supporting',
    baseType: 'rental',
    transactionType: 'inventory',
    description: 'List fixtures, furniture and condition at handover.',
    approvalRoute: 'none',
    mayIssueWithinMandate: true,
    signatureRoles: ['Property owner or agent', 'Tenant or occupant'],
  }),
  type({
    id: 'property_condition',
    label: 'Property Condition Report',
    category: 'supporting',
    classification: 'supporting',
    baseType: 'rental',
    transactionType: 'condition',
    description: 'Record condition and defects at a point in time.',
    approvalRoute: 'none',
    mayIssueWithinMandate: true,
    signatureRoles: ['Property owner or agent', 'Tenant or occupant'],
  }),
  type({
    id: 'property_handover',
    label: 'Property Handover Agreement / Form',
    category: 'supporting',
    classification: 'supporting',
    baseType: 'rental',
    transactionType: 'handover',
    description: 'Confirm property access, condition and handover.',
    approvalRoute: 'none',
    mayIssueWithinMandate: true,
    signatureRoles: ['Property owner or agent', 'Tenant or occupant'],
  }),
  type({
    id: 'key_handover',
    label: 'Key Handover Form',
    category: 'supporting',
    classification: 'supporting',
    baseType: 'rental',
    transactionType: 'handover',
    description: 'Record keys and access devices exchanged.',
    approvalRoute: 'none',
    mayIssueWithinMandate: true,
    signatureRoles: ['Person releasing access', 'Person receiving access'],
  }),
  type({
    id: 'viewing_acknowledgement',
    label: 'Viewing / Inspection Acknowledgement',
    category: 'supporting',
    classification: 'supporting',
    baseType: 'rental',
    transactionType: 'inspection',
    description: 'Acknowledge a viewing or inspection visit.',
    approvalRoute: 'none',
    mayIssueWithinMandate: true,
    signatureRoles: ['Agent or property representative', 'Visitor'],
  }),
  type({
    id: 'property_access',
    label: 'Property Access Authorisation',
    category: 'supporting',
    classification: 'supporting',
    baseType: 'rental',
    transactionType: 'access',
    description: 'Authorise scoped access to a property.',
    approvalRoute: 'owner',
    mayIssueWithinMandate: false,
    signatureRoles: ['Property owner or authorised principal', 'Authorised person'],
  }),
  type({
    id: 'property_reservation_form',
    label: 'Property Reservation Form',
    category: 'supporting',
    classification: 'transaction',
    baseType: 'sale',
    transactionType: 'reservation',
    description: 'Record a reservation request and payment evidence.',
    approvalRoute: 'review',
    mayIssueWithinMandate: false,
    signatureRoles: ['Seller or representative', 'Buyer'],
  }),
  type({
    id: 'payment_acknowledgement',
    label: 'Payment Acknowledgement',
    category: 'supporting',
    classification: 'supporting',
    baseType: 'rental',
    transactionType: 'payment',
    description: 'Acknowledge receipt of a property-related payment.',
    approvalRoute: 'none',
    mayIssueWithinMandate: true,
    signatureRoles: ['Payee or authorised representative', 'Payer'],
  }),
  type({
    id: 'property_possession',
    label: 'Property Possession Form',
    category: 'supporting',
    classification: 'supporting',
    baseType: 'rental',
    transactionType: 'possession',
    description: 'Confirm possession and the state of the property.',
    approvalRoute: 'none',
    mayIssueWithinMandate: true,
    signatureRoles: ['Property owner or agent', 'Occupant'],
  }),
];

export const AGREEMENT_STATUS_LABELS: Record<AgreementWorkflowStatus, string> = {
  draft: 'Draft',
  uploading: 'Uploading',
  processing_ocr: 'Processing OCR',
  extraction_review: 'Extraction review',
  pending_review: 'Pending review',
  pending_legal_review: 'Pending legal review',
  pending_owner_approval: 'Pending owner approval',
  pending_company_approval: 'Pending company approval',
  approved: 'Approved',
  issued: 'Issued',
  awaiting_signature: 'Awaiting signature',
  partially_signed: 'Partially signed',
  executed: 'Fully executed',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  expired: 'Expired',
  superseded: 'Superseded',
};

export const AGREEMENT_STATUS_ORDER: AgreementWorkflowStatus[] = [
  'draft',
  'uploading',
  'processing_ocr',
  'extraction_review',
  'pending_review',
  'pending_legal_review',
  'pending_owner_approval',
  'pending_company_approval',
  'approved',
  'issued',
  'awaiting_signature',
  'partially_signed',
  'executed',
  'rejected',
  'cancelled',
  'expired',
  'superseded',
];

export const DEFAULT_SIGNATURE_MODE = 'parallel' as const;

export function findAgreementType(idOrLabel: string | null | undefined) {
  if (!idOrLabel) return undefined;
  const value = idOrLabel.trim().toLowerCase();
  return AGREEMENT_TYPES.find(
    (item) => item.id === value || item.label.toLowerCase() === value
  );
}

export function findCategory(id: AgreementCategoryId) {
  return AGREEMENT_CATEGORIES.find((item) => item.id === id);
}

export function categoryForAgreementType(
  typeId: string | null | undefined,
  baseType?: string | null
): AgreementCategoryId {
  const configured = findAgreementType(typeId);
  if (configured) return configured.category;
  if (baseType === 'short_let') return 'short_let';
  if (baseType === 'sale') return 'sales';
  return 'tenancy';
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function stringFrom(value: unknown, fallback = '') {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return fallback;
}
