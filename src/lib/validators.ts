import { z } from 'zod';

// Common validation schemas
export const emailSchema = z.string().email('Invalid email address');
export const phoneSchema = z.string().regex(/^\+?[0-9\s-]{10,15}$/, 'Invalid phone number');
export const passwordSchema = z.string().min(8, 'Password must be at least 8 characters');
export const urlSchema = z.string().url('Invalid URL');
/**
 * IDs for records stored by Prisma. The current schema uses CUIDs, while
 * UUIDs are accepted for backwards compatibility with older records.
 */
export const recordIdSchema = z.union([
  z.string().cuid('Invalid ID format'),
  z.string().uuid('Invalid ID format'),
]);

/** @deprecated Use recordIdSchema for database record IDs. */
export const uuidSchema = recordIdSchema;
export const paginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  sort: z.string().optional(),
  order: z.enum(['asc', 'desc']).default('desc'),
});

// User schemas
export const createUserSchema = z.object({
  email: emailSchema,
  phone: phoneSchema.optional(),
  password: passwordSchema,
  role: z.enum(['landlord', 'tenant', 'agent', 'admin', 'estate_manager']),
  fullName: z.string().min(2, 'Name must be at least 2 characters'),
  avatarUrl: urlSchema.optional(),
});

export const updateUserSchema = z.object({
  fullName: z.string().min(2).optional(),
  phone: phoneSchema.optional(),
  avatarUrl: urlSchema.optional(),
  profileBio: z.string().max(500).optional(),
});

// Listing schemas
export const listingTypeSchema = z.enum(['rent', 'sale', 'short_let', 'share', 'commercial']);
export const propertyTypeSchema = z.enum(['apartment', 'house', 'duplex', 'land', 'office', 'shop', 'warehouse']);
export const privacyTypeSchema = z.enum(['entire_place', 'private_room', 'shared_room']);
export const propertyStructureSchema = z.enum([
  'house',
  'apartment',
  'barn',
  'bed_and_breakfast',
  'boat',
  'cabin',
  'camper_rv',
  'casa_particular',
  'castle',
  'cave',
  'container',
  'cycladic_home',
  'dammuso',
  'dome',
  'earth_home',
  'farm',
  'guesthouse',
  'hotel',
  'houseboat',
  'minsu',
  'riad',
  'ryokan',
  'shepherds_hut',
  'tent',
  'tiny_home',
  'tower',
  'treehouse',
  'trullo',
  'windmill',
  'yurt',
]);
export const bookingModelSchema = z.enum(['review_first_3_then_instant', 'instant_book']);
export const listingStatusSchema = z.enum(['draft', 'active', 'suspended', 'deleted']);
export const verificationTierSchema = z.enum(['basic', 'verified', 'inspected', 'certified']);

export const shortletListingSchema = z.object({
  propertyStructure: propertyStructureSchema,
  privacyType: privacyTypeSchema,
  guestsCount: z.number().int().positive().default(4),
  bedsCount: z.number().int().positive().default(1),
  bedroomsCount: z.number().int().nonnegative().default(1),
  bathroomsCount: z.number().positive().default(1),
  highlights: z.array(z.string().max(50)).max(2).optional(),
  bookingModel: bookingModelSchema,
  weekendPricing: z.number().nonnegative().optional(),
  discounts: z
    .object({
      new_listing_promotion: z.boolean().optional(),
      last_minute_percentage: z.number().int().min(0).max(100).optional(),
      weekly_percentage: z.number().int().min(0).max(100).optional(),
      monthly_percentage: z.number().int().min(0).max(100).optional(),
    })
    .optional(),
  houseRules: z.array(z.string().max(200)).optional(),
  safetyDisclosures: z
    .object({
      exterior_security_camera_present: z.boolean().default(false),
      noise_decibel_monitor_present: z.boolean().default(false),
      weapons_on_property: z.boolean().default(false),
    })
    .optional(),
  kycCompliance: z
    .object({
      address: z.object({
        country_code: z.string().optional(),
        street_address: z.string().optional(),
        apt_unit: z.string().optional(),
        city: z.string().optional(),
        state_province: z.string().optional(),
        postal_code: z.string().optional(),
      }),
      is_business_entity: z.boolean().default(false),
      attestation_accepted: z.boolean().default(false),
    })
    .optional(),
});

// Shortlet master payload creation (spec-exact field names)
export const createShortletListingSchema = z.object({
  title: z.string().min(1, 'Title is required').max(50, 'Title must be at most 50 characters'),
  description: z.string().max(5000).optional(),
  listingType: z.literal('short_let'),
  property_structure: propertyStructureSchema.optional(),
  privacy_type: privacyTypeSchema,
  location: z.object({
    formatted_address: z.string().min(1, 'Address is required'),
    coordinates: z.object({
      lat: z.number(),
      lng: z.number(),
    }),
    show_precise_location: z.boolean().optional(),
  }),
  floor_plan: z.object({
    guests_count: z.number().int().min(1, 'At least 1 guest is required'),
    bedrooms_count: z.number().int().min(0, 'Bedrooms cannot be negative'),
    beds_count: z.number().int().min(1, 'At least 1 bed is required'),
    bathrooms_count: z.number().min(0.5, 'At least 0.5 bathroom is required').multipleOf(0.5),
  }),
  amenities: z.array(z.string()).optional(),
  photos: z.array(z.object({
    photo_id: z.string(),
    url: z.string().url('Invalid photo URL'),
    is_cover: z.boolean().optional(),
    order: z.number().int().optional(),
  })).min(5, 'At least 5 photos are required'),
  highlights: z.array(z.string()).max(2, 'Maximum 2 highlights allowed').optional(),
  house_rules: z.array(z.string()).optional(),
  booking_model: bookingModelSchema.optional(),
  pricing: z.object({
    currency: z.string().min(1, 'Currency is required'),
    base_price: z.number().positive('Base price must be positive'),
    weekend_pricing: z.number().nonnegative().optional(),
  }),
  discounts: z.record(z.any()).optional(),
  safety_disclosures: z.object({
    exterior_security_camera_present: z.boolean().default(false),
    noise_decibel_monitor_present: z.boolean().default(false),
    weapons_on_property: z.boolean().default(false),
  }).optional(),
  kyc_compliance: z.object({
    address: z.object({
      country_code: z.string().min(1),
      street_address: z.string().min(1),
      apt_unit: z.string().optional(),
      city: z.string().min(1),
      state_province: z.string().min(1),
      postal_code: z.string().optional(),
    }),
    is_business_entity: z.boolean().default(false),
    attestation_accepted: z.boolean().refine(v => v === true, 'Attestation must be accepted'),
  }).optional(),
});

export const createListingSchema = z.object({
  title: z.string().min(5, 'Title must be at least 5 characters').max(100),
  description: z.string().max(5000).optional(),
  listingType: listingTypeSchema,
  propertyType: propertyTypeSchema.optional(),
  address: z.string().min(5, 'Address must be at least 5 characters'),
  area: z.string().min(2, 'Area is required').optional(),
  state: z.string().min(2).default('Lagos'),
  city: z.string().optional(),
  postalCode: z.string().optional(),
  floors: z.number().int().nonnegative().optional(),
  price: z.number().positive('Price must be positive'),
  pricePeriod: z.enum(['night', 'month', 'year', 'total']).optional(),
  cautionDeposit: z.number().nonnegative().optional(),
  serviceCharge: z.number().nonnegative().optional(),
agreementFee: z.number().nonnegative().optional(),
agencyFee: z.number().nonnegative().optional(),
stampDuty: z.number().nonnegative().optional(),
  bedrooms: z.number().int().nonnegative().optional(),
  bathrooms: z.number().int().nonnegative().optional(),
  toilets: z.number().int().nonnegative().optional(),
  sizeSqm: z.number().positive().optional(),
  floorLevel: z.number().int().nonnegative().optional(),
  furnished: z.boolean().default(false),
  parkingSpaces: z.number().int().nonnegative().default(0),
  amenities: z.array(z.string()).optional(),
  availableFrom: z.string().datetime().optional(),
  minimumStay: z.number().int().positive().optional(),
  allowShortlet: z.boolean().default(false).optional(),
  ownerEmail: z.string().email().optional(),
  propertyId: z.string().cuid().optional(),
  spaceId: z.string().cuid().optional(),
});

export const updateListingSchema = createListingSchema.partial().extend({
  status: listingStatusSchema.optional(),
  verificationTier: verificationTierSchema.optional(),
  isFeatured: z.boolean().optional(),
  allowShortlet: z.boolean().optional(),
  // Shortlet-specific partial fields
  guests_count: z.number().int().min(1).optional(),
  beds_count: z.number().int().min(1).optional(),
  bedrooms_count: z.number().int().min(0).optional(),
  bathrooms_count: z.number().min(0.5).multipleOf(0.5).optional(),
  privacy_type: privacyTypeSchema.optional(),
  property_structure: propertyStructureSchema.optional(),
  booking_model: bookingModelSchema.optional(),
  weekend_pricing: z.number().nonnegative().optional(),
  discounts: z.record(z.any()).optional(),
  highlights: z.array(z.string()).max(2).optional(),
  house_rules: z.array(z.string()).optional(),
  safety_disclosures: z.object({
    exterior_security_camera_present: z.boolean().optional(),
    noise_decibel_monitor_present: z.boolean().optional(),
    weapons_on_property: z.boolean().optional(),
  }).optional(),
  kyc_compliance: z.object({
    address: z.object({
      country_code: z.string().optional(),
      street_address: z.string().optional(),
      apt_unit: z.string().optional(),
      city: z.string().optional(),
      state_province: z.string().optional(),
      postal_code: z.string().optional(),
    }),
    is_business_entity: z.boolean().optional(),
    attestation_accepted: z.boolean().optional(),
  }).optional(),
  photos: z.array(z.object({
    photo_id: z.string(),
    url: z.string().url(),
    is_cover: z.boolean().optional(),
    order: z.number().int().optional(),
  })).optional(),
});

export const listingFilterSchema = paginationSchema.extend({
  availability: z.enum(['now', 'upcoming']).optional(),
  q: z.string().optional(), // Text search for title, description, location
  location: z.string().optional(),
  collection: z.enum(['featured', 'land', 'commercial']).optional(),
  listingType: listingTypeSchema.optional(),
  propertyType: propertyTypeSchema.optional(),
  area: z.string().optional(),
  state: z.string().optional(),
  minPrice: z.coerce.number().finite().nonnegative().optional(),
  maxPrice: z.coerce.number().finite().positive().optional(),
  minBedrooms: z.coerce.number().int().nonnegative().optional(),
  maxBedrooms: z.coerce.number().int().positive().optional(),
  minBathrooms: z.coerce.number().int().nonnegative().optional(),
  minSize: z.coerce.number().nonnegative().optional(),
  maxSize: z.coerce.number().positive().optional(),
  minGuests: z.coerce.number().int().positive().optional(),
  furnished: z.enum(['true', 'false']).transform((value) => value === 'true').optional(),
  instantBook: z.enum(['true', 'false']).transform((value) => value === 'true').optional(),
  verifiedOnly: z.enum(['true', 'false']).transform((value) => value === 'true').optional(),
  titleReviewed: z.enum(['true', 'false']).transform((value) => value === 'true').optional(),
  amenities: z.string().optional(),
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  verificationTier: verificationTierSchema.optional(),
  status: listingStatusSchema.optional(),
  sortBy: z.enum(['newest', 'price_asc', 'price_desc', 'most_verified']).default('newest'),
  ownerId: z.string().optional(),
  ids: z.string().optional(),
});

// Verification schemas
export const verificationLayerStatusSchema = z.enum(['pending', 'approved', 'rejected']);
export const verificationOverallStatusSchema = z.enum(['not_started', 'in_progress', 'certified', 'rejected']);
export const idTypeSchema = z.enum(['nin', 'bvn', 'passport', 'drivers_licence', 'voters_card']);

export const submitLayer1Schema = z.object({
  listingId: uuidSchema,
  docUrl: urlSchema,
});

// Document Upload schemas
export const documentTypeSchema = z.enum(['ownership', 'id', 'photos', 'utility']);

export const documentUploadSchema = z.object({
  documentType: documentTypeSchema,
  listingId: z.string().min(1, 'Listing ID is required'),
  fileName: z.string().optional(),
});

// File validation constants
export const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
export const ACCEPTED_DOC_TYPES = ['application/pdf', ...ACCEPTED_IMAGE_TYPES];

export const validateFileType = (mimeType: string, documentType: string): boolean => {
  if (documentType === 'photos') {
    return ACCEPTED_IMAGE_TYPES.includes(mimeType);
  }
  return ACCEPTED_DOC_TYPES.includes(mimeType);
};

export const validateFileSize = (size: number): boolean => {
  return size <= MAX_FILE_SIZE;
};

export const verifyIdentitySchema = z.object({
  verificationId: z.string().cuid(),
  verificationType: z.enum(['nin', 'bvn']),
  number: z.string().min(10).max(11),
  firstName: z.string().min(2),
  lastName: z.string().min(2),
});

export const layer2IdentitySchema = z.object({
  listingId: uuidSchema,
  idType: z.enum(['nin', 'bvn']).optional(),
});

export const oldVerifyIdentitySchema = z.object({
  listingId: uuidSchema,
  idType: idTypeSchema,
  idNumber: z.string().min(11).max(20),
});

export const confirmIdentitySchema = z.object({
  listingId: uuidSchema,
  confirmed: z.boolean(),
});

export const uploadVideoSchema = z.object({
  listingId: uuidSchema,
  videoUrl: urlSchema,
});

// Video upload validation constants
export const MAX_VIDEO_SIZE = 100 * 1024 * 1024; // 100MB
export const ACCEPTED_VIDEO_TYPES = [
  'video/mp4',
  'video/quicktime',
  'video/x-msvideo',
  'video/webm',
];

export const videoUploadFormSchema = z.object({
  verificationId: z.string().cuid(),
  listingId: z.string().cuid(),
});

export const requestInspectionSchema = z.object({
  listingId: uuidSchema,
  preferredDate: z.string().datetime(),
  preferredTime: z.string().regex(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/),
});

export const completeInspectionSchema = z.object({
  inspectionId: z.string().cuid(),
  status: z.enum(['passed', 'failed', 'requires_followup']),
  report: z.string().min(50, 'Report must be at least 50 characters'),
  rating: z.number().min(1).max(5),
  issues: z.array(z.string()).optional(),
  reportUrl: urlSchema.optional(),
});

export const adminReviewSchema = z.object({
  listingId: uuidSchema,
  layer: z.number().int().min(1).max(5),
  action: z.enum(['approve', 'reject']),
  notes: z.string().optional(),
});

export const startVerificationSchema = z.object({
  listingId: uuidSchema,
});

export const updateVerificationSchema = z.object({
  status: z.enum(['certified', 'rejected']).optional(),
  rejectionReason: z.string().optional(),
  adminNotes: z.string().optional(),
});

export const getMyVerificationsSchema = z.object({
  status: verificationOverallStatusSchema.optional(),
  listingId: uuidSchema.optional(),
});

// Transaction schemas
export const transactionTypeSchema = z.enum([
  'rent',
  'caution',
  'sale',
  'short_let',
  'service_charge',
]);
export const transactionStatusSchema = z.enum(['pending', 'in_escrow', 'released', 'failed', 'refunded']);

export const initiatePaymentSchema = z.object({
  listingId: z.string().cuid('Invalid ID format'),
  agreementId: uuidSchema.optional(),
  type: transactionTypeSchema,
  amount: z.number().positive(),
  email: emailSchema.optional(),
  phone: phoneSchema.optional(),
  metadata: z.record(z.string()).optional(),
  collectionType: z.enum(['direct','managed']).default('direct'),
  managedById: uuidSchema.optional(),
});

// Payment verification schema for Phase D
export const verifyPaymentSchema = z.object({
  reference: z.string().min(1, 'Payment reference is required'),
});

export const releaseEscrowSchema = z.object({
  releaseTo: z.enum(['payee', 'split']),
}).strict();

export const transactionFiltersSchema = paginationSchema.extend({
  userId: uuidSchema.optional(),
  status: transactionStatusSchema.optional(),
  type: transactionTypeSchema.optional(),
  listingId: uuidSchema.optional(),
  agreementId: uuidSchema.optional(),
});

export const webhookSchema = z.object({
  event: z.string(),
  data: z.record(z.unknown()),
});

// Agreement schemas
export const agreementTypeSchema = z.enum(['rental', 'sale', 'short_let', 'share']);
export const agreementStatusSchema = z.enum([
  'draft', 'pending_landlord', 'pending_tenant', 'tenant_signed',
  'landlord_signed', 'fully_signed', 'terminated', 'expired'
]);

export const createAgreementSchema = z.object({
  listingId: z.string().min(1).max(100),
  tenantId: z.string().min(1).max(100),
  agentId: z.string().min(1).max(100).optional(),
  type: agreementTypeSchema,
  startDate: z.string().datetime(),
  endDate: z.string().datetime(),
  rentAmount: z.number().nonnegative('Amount cannot be negative'),
  rentPeriod: z.enum(['monthly', 'quarterly', 'annually', 'weekly', 'nightly']),
  cautionDeposit: z.number().nonnegative().optional(),
  serviceCharge: z.number().nonnegative().optional(),
  noticePeriodDays: z.number().int().positive().default(30),
  specialClauses: z.string().optional(),
  templateVars: z.record(z.unknown()).optional(),
  riskTier: z.enum(['self_serve', 'review_required']).optional(),
  jurisdictionState: z.string().optional(),
  governingStatute: z.string().optional(),
  headTenantVerified: z.boolean().optional(),
  finalizedAt: z.string().datetime().optional(),
  agreementTitle: z.string().min(2).max(200).optional(),
  agreementTypeId: z.string().min(2).max(100).optional(),
  category: z.enum(['tenancy', 'short_let', 'agency', 'sales', 'supporting']).optional(),
  classification: z.enum(['contractual', 'transaction', 'supporting']).optional(),
  creationMethod: z.enum(['upload', 'template']).optional(),
  transactionType: z.string().max(80).optional(),
  dealId: z.string().max(100).optional(),
  sourceDocumentId: z.string().max(100).optional(),
  sourceDocumentUrl: z.string().max(2048).optional(),
  sourceDocumentName: z.string().max(240).optional(),
  submitForReview: z.boolean().optional(),
  signatureMode: z.enum(['sequential', 'parallel']).optional(),
  extraction: z
    .object({
      fields: z.record(z.string()),
      confidence: z.record(z.number()).optional(),
      warnings: z.array(z.string()).optional(),
      mode: z.enum(['text', 'ocr', 'manual', 'fallback']).optional(),
    })
    .optional(),
  additionalSignatories: z
    .array(
      z.object({
        name: z.string().min(2).max(160),
        email: z.string().email().optional().or(z.literal('')),
        role: z.string().min(2).max(80),
      })
    )
    .max(6)
    .optional(),
}).refine((data) => {
  const start = new Date(data.startDate);
  const end = new Date(data.endDate);
  return end > start;
}, {
  message: 'End date must be after start date',
  path: ['endDate'],
});

export const signAgreementSchema = z.object({
  signature: z.string().trim().min(1).max(2800000),
  method: z.enum(['type','draw','upload']),
  hash: z.string().regex(/^sha256:[a-f0-9]{64}$/),
  consentGiven: z.literal(true),
  verificationId: z.string().cuid(),
});

// Message schemas (Phase E: Messaging System)
export const createConversationSchema = z.object({
  listingId: z.string().cuid(),
  participantId: z.string().cuid(),
  subject: z.string().max(200).optional(),
});

export const sendMessageSchema = z.object({
  content: z.string().min(1, 'Message cannot be empty').max(5000, 'Message too long'),
  attachmentUrl: urlSchema.optional(),
  attachmentType: z.enum(['image', 'document', 'video']).optional(),
}).refine(
  (data) => {
    // If attachmentUrl is provided, attachmentType must also be provided
    if (data.attachmentUrl && !data.attachmentType) {
      return false;
    }
    return true;
  },
  {
    message: 'attachmentType is required when attachmentUrl is provided',
    path: ['attachmentType'],
  }
);

export const messageFilterSchema = paginationSchema.extend({
  conversationId: uuidSchema,
  since: z.string().datetime().optional(),
  before: z.string().cuid().optional(), // For cursor-based pagination
});

// Organisation schemas
export const orgPlanTierSchema = z.enum(['starter', 'growth', 'enterprise']);
export const orgMemberRoleSchema = z.enum(['manager', 'accountant', 'maintenance', 'owner_view']);
export const orgMemberStatusSchema = z.enum(['pending', 'active', 'removed']);

export const createOrganisationSchema = z.object({
  name: z.string().min(2).max(100),
  billingEmail: emailSchema.optional(),
  address: z.string().optional(),
  cacNumber: z.string().optional(),

});

export const subscribeOrgSchema = z.object({
  plan: z.enum(['starter', 'professional', 'enterprise']),
  paymentMethod: z.string().optional(), // Paystack authorization code
});

export const updateSubscriptionSchema = z.object({
  plan: z.enum(['starter', 'professional', 'enterprise']).optional(),
  status: z.enum(['active', 'paused', 'cancelled']).optional(),
});

export const inviteOrgMemberSchema = z.object({
  orgId: uuidSchema,
  email: emailSchema,
  role: orgMemberRoleSchema,
});

export const acceptInviteSchema = z.object({
  inviteToken: z.string().min(1),
});

export const createMaintenanceTicketSchema = z.object({
  orgId: z.string().min(1),
  unitId: z.string().min(1).optional(),
  listingId: z.string().min(1).optional(),
  buildingId: z.string().min(1).optional(),
  tenantId: z.string().min(1).optional(),
  title: z.string().min(5).max(200),
  description: z.string().max(2000).optional(),
  category: z.enum(['plumbing', 'electrical', 'structural', 'security', 'cleaning', 'other']),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
  photoUrls: z.array(urlSchema).optional(),
  assignedTo: z.string().min(1).optional(),
});

export const updateMaintenanceTicketSchema = z.object({
  ticketId: uuidSchema,
  status: z.enum(['open', 'assigned', 'in_progress', 'resolved', 'closed']).optional(),
  assignedTo: uuidSchema.optional(),
  resolutionNote: z.string().optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
});

// Application schemas
export const applicationStatusSchema = z.enum(['pending', 'under_review', 'accepted', 'rejected', 'withdrawn']);

export const createApplicationSchema = z.object({
  listingId: z.string().min(1),
  message: z.string().max(2000).optional(),
  moveInDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid move-in date').optional(),
  occupants: z.coerce.number().int().min(1).max(50).default(1),
  monthlyBudget: z.coerce.number().finite().nonnegative().optional(),
});

export const updateApplicationSchema = z.object({
  status: z.enum(['under_review', 'accepted', 'rejected', 'withdrawn']),
  landlordNotes: z.string().max(2000).optional(),
  rejectionReason: z.string().max(1000).optional(),
  stage: z.enum(['submitted', 'screening', 'guarantor_pending', 'approved', 'rejected']).optional(),
  screeningStatus: z.record(z.string(), z.string()).optional(),
  guarantorData: z.record(z.string(), z.unknown()).optional(),
  requestedInfoAt: z.string().datetime().optional(),
});

export const applicationFiltersSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  status: applicationStatusSchema.optional(),
  listingId: z.string().cuid().optional(),
  stage: z.enum(['submitted', 'screening', 'guarantor_pending', 'approved', 'rejected']).optional(),
});

export const addApplicationDocumentSchema = z.object({
  name: z.string().min(1, 'Document name is required'),
  url: z.string().url('Invalid document URL'),
  type: z.string().min(1, 'Document type is required'),
});

export const requestInfoSchema = z.object({
  note: z.string().min(5, 'Please provide a brief note').max(1000),
});

export const approveApplicationSchema = z.object({
  createAgreement: z.boolean().default(true),
});

export type CreateApplicationInput = z.infer<typeof createApplicationSchema>;
export type UpdateApplicationInput = z.infer<typeof updateApplicationSchema>;
export type ApplicationFilters = z.infer<typeof applicationFiltersSchema>;

// Screening calls
export const scheduleScreeningSchema = z.object({
  listingId: uuidSchema,
  tenantId: uuidSchema,
  scheduledAt: z.string().datetime(),
});

export const updateScreeningSchema = z.object({
  screeningId: uuidSchema,
  status: z.enum(['scheduled', 'completed', 'cancelled', 'no_show']).optional(),
  notes: z.string().optional(),
});

// Tenant shortlets (sublet requests)
export const tenantShortletStatusSchema = z.enum(['pending', 'approved', 'rejected', 'revoked', 'withdrawn']);

export const requestTenantShortletSchema = z.object({
  listingId: uuidSchema,
  notes: z.string().max(500).optional(),
});

export const updateTenantShortletSchema = z.object({
  status: tenantShortletStatusSchema,
  notes: z.string().max(500).optional(),
});

// Disputes
export const createDisputeSchema = z.object({
  listingId: uuidSchema.optional(),
  type: z.enum(['non_delivery', 'misrepresentation', 'refund', 'other']),
  description: z.string().min(10).max(2000),
});

export const adminDisputeActionSchema = z.object({
  disputeId: uuidSchema,
  action: z.enum(['investigate', 'mediate', 'resolve', 'close']),
  resolution: z.string().optional(),
});

// Type exports
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type CreateListingInput = z.infer<typeof createListingSchema>;
export type UpdateListingInput = z.infer<typeof updateListingSchema>;
export type CreateShortletListingInput = z.infer<typeof createShortletListingSchema>;
export type ShortletListingInput = z.infer<typeof shortletListingSchema>;
export type ListingFilters = z.infer<typeof listingFilterSchema>;
export type InitiatePaymentInput = z.infer<typeof initiatePaymentSchema>;
export type ReleaseEscrowInput = z.infer<typeof releaseEscrowSchema>;
export type TransactionFilters = z.infer<typeof transactionFiltersSchema>;
export type CreateAgreementInput = z.infer<typeof createAgreementSchema>;
export type SignAgreementInput = z.infer<typeof signAgreementSchema>;
export type CreateConversationInput = z.infer<typeof createConversationSchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;
export type CreateOrganisationInput = z.infer<typeof createOrganisationSchema>;
export type InviteOrgMemberInput = z.infer<typeof inviteOrgMemberSchema>;
export type CreateMaintenanceTicketInput = z.infer<typeof createMaintenanceTicketSchema>;
export type UpdateMaintenanceTicketInput = z.infer<typeof updateMaintenanceTicketSchema>;
export type ScheduleScreeningInput = z.infer<typeof scheduleScreeningSchema>;
export type CreateDisputeInput = z.infer<typeof createDisputeSchema>;
export type UpdateAgreementInput = Partial<z.infer<typeof createAgreementSchema>> & { status?: string };
export type UpdateOrganisationInput = Partial<z.infer<typeof createOrganisationSchema>>;
export type UpdateScreeningInput = Partial<z.infer<typeof scheduleScreeningSchema>> & { status?: string; meetingUrl?: string; notes?: string };
export type VerifyIdentityInput = z.infer<typeof verifyIdentitySchema>;
export type DocumentUploadInput = z.infer<typeof documentUploadSchema>;
export type SubscribeOrgInput = z.infer<typeof subscribeOrgSchema>;
export type UpdateSubscriptionInput = z.infer<typeof updateSubscriptionSchema>;
export interface OnboardingFormData {
  role: string;
  fullName: string;
  phone?: string;
  agentBio?: string;
  agentAreas?: string[];
}

// ===========================================================================
// ADMIN DASHBOARD SCHEMAS (Phase G)
// ===========================================================================

export const approveVerificationSchema = z.object({
  notes: z.string().max(1000).optional(),
});

export const rejectVerificationSchema = z.object({
  reason: z.string().min(10).max(1000),
  layer: z.number().min(1).max(5).optional(),
});

export const approveBusinessVerificationSchema = z.object({
  notes: z.string().max(1000).optional(),
});

export const rejectBusinessVerificationSchema = z.object({
  reason: z.string().min(10).max(1000),
});

export const updateUserAdminSchema = z.object({
  role: z.enum(['landlord', 'tenant', 'agent', 'admin', 'estate_manager']).optional(),
  status: z.enum(['active', 'suspended', 'banned']).optional(),
  phoneVerified: z.boolean().optional(),
  emailVerified: z.boolean().optional(),
});

export const bankDetailsSchema = z.object({
  accountNumber: z.string().regex(/^\d{10}$/, 'Account number must be 10 digits'),
  bankCode: z.string().min(3, 'Bank code is required'),
});

export const suspendUserSchema = z.object({
  reason: z.string().min(10).max(500),
});

export const banUserSchema = z.object({
  reason: z.string().min(10).max(500),
});

export const approveAgentSchema = z.object({
  agentTier: z.enum(['standard', 'senior', 'probation']).default('probation'),
  notes: z.string().max(500).optional(),
});

export const dismissFlagsSchema = z.object({
  reason: z.string().max(500).optional(),
});

export const suspendListingSchema = z.object({
  reason: z.string().min(10).max(500),
});

export const revenueFiltersSchema = paginationSchema.extend({
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  groupBy: z.enum(['day', 'week', 'month']).default('month'),
});

export const auditLogFiltersSchema = paginationSchema.extend({
  adminId: uuidSchema.optional(),
  action: z.string().optional(),
  targetType: z.string().optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
});

export const adminUserFiltersSchema = paginationSchema.extend({
  role: z.enum(['landlord', 'tenant', 'agent', 'admin', 'estate_manager']).optional(),
  status: z.enum(['active', 'suspended', 'banned']).optional(),
  search: z.string().optional(),
});

export const verificationQueueFiltersSchema = paginationSchema.extend({
  status: verificationLayerStatusSchema.optional(),
  layer: z.coerce.number().int().min(1).max(5).optional(),
});

export const flaggedListingsFiltersSchema = paginationSchema.extend({
  resolved: z.coerce.boolean().optional(),
  flagType: z.enum(['fraud', 'duplicate', 'misleading', 'wrong_price', 'harassment', 'other']).optional(),
});

// Type exports for Phase G
export type ApproveVerificationInput = z.infer<typeof approveVerificationSchema>;
export type RejectVerificationInput = z.infer<typeof rejectVerificationSchema>;
export type ApproveBusinessVerificationInput = z.infer<typeof approveBusinessVerificationSchema>;
export type RejectBusinessVerificationInput = z.infer<typeof rejectBusinessVerificationSchema>;
export type UpdateUserAdminInput = z.infer<typeof updateUserAdminSchema>;
export type SuspendUserInput = z.infer<typeof suspendUserSchema>;
export type BanUserInput = z.infer<typeof banUserSchema>;
export type ApproveAgentInput = z.infer<typeof approveAgentSchema>;
export type DismissFlagsInput = z.infer<typeof dismissFlagsSchema>;
export type SuspendListingInput = z.infer<typeof suspendListingSchema>;
export type RevenueFilters = z.infer<typeof revenueFiltersSchema>;
export type AuditLogFilters = z.infer<typeof auditLogFiltersSchema>;
export type AdminUserFilters = z.infer<typeof adminUserFiltersSchema>;
export type VerificationQueueFilters = z.infer<typeof verificationQueueFiltersSchema>;
export type FlaggedListingsFilters = z.infer<typeof flaggedListingsFiltersSchema>;

// ===========================================================================
// NOTIFICATION SCHEMAS (Phase H)
// ===========================================================================

export const notificationTypeSchema = z.enum([
  'rent_due',
  'payment',
  'message',
  'verification',
  'agreement',
  'maintenance',
  'screening',
  'system',
]);

export const createNotificationSchema = z.object({
  userId: z.string().cuid(),
  type: notificationTypeSchema,
  title: z.string().min(1).max(200),
  message: z.string().min(1).max(1000),
  actionUrl: z.string().url().optional(),
  metadata: z.record(z.unknown()).optional(),
});

export const notificationFiltersSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(50).default(20),
  read: z.enum(['true', 'false']).optional(),
  type: notificationTypeSchema.optional(),
});

export const markNotificationReadSchema = z.object({
  read: z.boolean(),
});

// Type exports
export type NotificationTypeEnum = z.infer<typeof notificationTypeSchema>;
export type CreateNotificationInput = z.infer<typeof createNotificationSchema>;
export type NotificationFilters = z.infer<typeof notificationFiltersSchema>;

// ===========================================================================
// LEGAL INTEGRITY & DISPUTE ROUTING VALIDATORS
// ===========================================================================

export const documentVersionSchema = z.object({
  documentId: uuidSchema,
  version: z.number().int().positive(),
  url: z.string().url(),
  sizeBytes: z.number().int().nonnegative().optional(),
  mimeType: z.string().optional(),
  contentHash: z.string().regex(/^sha256:[a-f0-9]{64}$/i, 'Invalid SHA-256 hash format'),
  chainHash: z.string().regex(/^sha256:[a-f0-9]{64}$/i).optional(),
  approvedBy: z.string().cuid().optional(),
});

export const documentAccessActionSchema = z.enum(['view', 'download', 'print', 'share']);

export const documentAccessLogSchema = z.object({
  documentId: uuidSchema,
  userId: uuidSchema,
  action: documentAccessActionSchema,
  ipAddress: z.string().ip().optional(),
  userAgent: z.string().optional(),
});

export const agreementLockStatusSchema = z.enum(['mutable', 'locked', 'immutable']);

export const agreementFinalizeSchema = z.object({});

export const evidencePackSealStatusSchema = z.enum(['draft', 'pending_review', 'sealed', 'revoked']);

export const evidenceExhibitSchema = z.object({
  packId: uuidSchema,
  exhibitNumber: z.string().min(1),
  category: z.enum(['agreement', 'signature', 'stamp_certificate', 'payment', 'message', 'audit_log', 'other']),
  contentHash: z.string().regex(/^sha256:[a-f0-9]{64}$/i).optional(),
  title: z.string().min(1),
  description: z.string().optional(),
  url: z.string().url().optional(),
  sourceRecordId: z.string().optional(),
  sourceTable: z.string().optional(),
  sortOrder: z.number().int().nonnegative().default(0),
});

export const evidencePackSealSchema = z.object({
  packId: uuidSchema,
  note: z.string().optional(),
});

export const evidencePackRevokeSchema = z.object({
  packId: uuidSchema,
  reason: z.string().min(5, 'Reason is required'),
});

export const disputeTypeSchema = z.enum([
  'tenancy_non_delivery', 'tenancy_habitability', 'tenancy_illegal_eviction',
  'tenancy_rent_dispute', 'tenancy_utility_dispute', 'tenancy_security_deposit',
  'tenancy_disturbance', 'sale_agreement_breach', 'sale_fraudulent_misrepresentation',
  'sale_title_dispute', 'sale_payment_dispute', 'paystack_chargeback', 'other',
]);

export const disputeStatusSchema = z.enum([
  'open', 'investigating', 'routed', 'consent_required', 'consent_granted',
  'conflict_check', 'engaged', 'mediated', 'resolved', 'closed',
]);

export const lawyerVerificationStatusSchema = z.enum(['pending', 'under_review', 'verified', 'rejected', 'suspended']);

export const engagementTypeSchema = z.enum(['full_representation', 'advisory_only', 'document_review', 'limited_scope']);

export const engagementStatusSchema = z.enum([
  'draft', 'sent_to_client', 'consent_pending', 'consent_rejected',
  'consent_accepted', 'active', 'completed', 'withdrawn',
]);

export const conflictCheckStatusSchema = z.enum(['not_checked', 'clear', 'conflict', 'waived']);

export const lawyerProfileSchema = z.object({
  lawFirmId: uuidSchema,
  userId: uuidSchema.optional(),
  fullName: z.string().min(2),
  email: z.string().email(),
  callToBarNumber: z.string().min(1),
  yearOfCall: z.number().int().positive(),
  nbaNumber: z.string().optional(),
  nbaYear: z.number().int().optional(),
  specializationAreas: z.array(z.string()),
  isPrincipalPartner: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

export const lawyerProfileUpdateSchema = lawyerProfileSchema.partial().extend({
  lawFirmId: uuidSchema.optional(),
});

export const engagementSchema = z.object({
  caseId: uuidSchema,
  type: engagementTypeSchema,
  scopeOfWork: z.string().min(20, 'Scope must be at least 20 characters'),
  feeModel: z.object({
    type: z.enum(['fixed', 'hourly', 'retainer', 'contingency']).optional(),
    amount: z.number().positive().optional(),
    currency: z.string().default('NGN'),
    billingFrequency: z.string().optional(),
    scope: z.string().optional(),
  }).passthrough(),
  disbursements: z.array(z.object({ item: z.string(), estimate: z.number().optional() })).optional(),
  estimatedDuration: z.string().optional(),
  advancePaymentRequired: z.boolean().default(false),
  advancePaymentAmount: z.number().nonnegative().optional(),
  clientConsentText: z.string().min(10, 'Consent text must be at least 10 characters'),
});

export const engagementConsentSchema = z.object({
  consented: z.boolean(),
});

export const lawyerReviewSchema = z.object({
  status: z.enum(['approved', 'rejected']),
  notes: z.string().optional(),
});

export const conflictCheckSchema = z.object({
  caseId: uuidSchema,
  lawFirmId: uuidSchema,
  lawyerProfileId: uuidSchema.optional(),
  adversePartyType: z.enum(['landlord', 'tenant', 'organisation', 'user']),
  adversePartyId: uuidSchema,
  adversePartyName: z.string().min(1),
});

export const lawyerDocumentSchema = z.object({
  engagementId: uuidSchema,
  documentId: uuidSchema,
  reviewStatus: z.enum(['pending', 'approved', 'rejected', 'amended']).default('pending'),
  lawyerNotes: z.string().optional(),
  redlinedUrl: z.string().url().optional(),
});

// Type exports
export type DocumentVersionInput = z.infer<typeof documentVersionSchema>;
export type DocumentAccessLogInput = z.infer<typeof documentAccessLogSchema>;
export type AgreementFinalizeInput = z.infer<typeof agreementFinalizeSchema>;
export type EvidenceExhibitInput = z.infer<typeof evidenceExhibitSchema>;
export type EvidencePackSealInput = z.infer<typeof evidencePackSealSchema>;
export type EvidencePackRevokeInput = z.infer<typeof evidencePackRevokeSchema>;
export type DisputeInput = z.infer<typeof createDisputeSchema>;
export type LawyerProfileInput = z.infer<typeof lawyerProfileSchema>;
export type LawyerProfileUpdateInput = z.infer<typeof lawyerProfileUpdateSchema>;
export type EngagementInput = z.infer<typeof engagementSchema>;
export type EngagementConsentInput = z.infer<typeof engagementConsentSchema>;
export type LawyerReviewInput = z.infer<typeof lawyerReviewSchema>;
export type ConflictCheckInput = z.infer<typeof conflictCheckSchema>;
export type LawyerDocumentInput = z.infer<typeof lawyerDocumentSchema>;

export type MarkNotificationReadInput = z.infer<typeof markNotificationReadSchema>;

// ===========================================================================
// ONBOARDING
// ===========================================================================

export const onboardingLocationSchema = z.object({
  countryCode: z.string().length(2, 'Select a country'),
  jurisdictionId: z.string().min(1).optional(),
  jurisdictionCode: z.string().min(1).optional(),
  city: z.string().min(2, 'Enter a city').max(100),
  addressLine1: z.string().max(200).optional(),
  addressLine2: z.string().max(200).optional(),
});

export const onboardingContactSchema = z.object({
  phone: phoneSchema,
});

export const onboardingPhoneVerifySchema = z.object({
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code'),
});

/**
 * Dojah's direct API covers NIN and BVN only, and both are 11 digits. The
 * passport/licence/voter's-card paths stay on the country module for other
 * flows; onboarding asks for a number Dojah can actually confirm.
 */
export const onboardingIdentitySchema = z.object({
  idType: z.enum(['nin', 'bvn'], {
    errorMap: () => ({ message: 'Choose NIN or BVN' }),
  }),
  number: z
    .string()
    .regex(/^\d{11}$/, 'Enter the 11-digit number')
    .transform((value) => value.trim()),
});

export const onboardingEmploymentSchema = z.object({
  employmentStatus: z.enum([
    'employed',
    'self_employed',
    'business_owner',
    'student',
    'retired',
    'unemployed',
  ]),
  employmentType: z
    .enum(['full_time', 'part_time', 'contract', 'freelance', 'internship'])
    .optional(),
  employerName: z.string().min(2, 'Enter your employer').max(120).optional(),
  jobTitle: z.string().min(2, 'Enter your job title').max(120).optional(),
  yearlyIncome: z.coerce.number().finite().nonnegative().optional(),
  yearsInEmployment: z.string().max(20).optional(),
});

export const onboardingGuarantorSchema = z.object({
  guarantorName: z.string().min(2, "Enter your guarantor's name").max(120),
  guarantorPhone: phoneSchema,
  guarantorRelationship: z.string().min(2, 'Describe your relationship').max(60),
  guarantorAddress: z.string().max(200).optional(),
  guarantorOccupation: z.string().max(120).optional(),
});

export const onboardingRentalApplicationSchema = z.object({
  addressLine1: z.string().min(4, 'Enter your address').max(200),
  addressLine2: z.string().max(200).optional(),
  city: z.string().min(2, 'Enter your city').max(100),
  preferredListingType: z.enum(['rent', 'sale', 'short_let', 'share', 'commercial']).optional(),
  monthlyBudget: z.coerce.number().finite().nonnegative().optional(),
});

// Tenant profile — per-section schemas for PATCH /api/users/me/tenant-profile.
//
// Every field is optional so a section can be saved partially: the page saves
// one section at a time and a user is free to stop halfway through. Enum and
// number fields still reject bad input rather than coercing it to null, which
// is what the old hand-written `if` chain in the profile route did.

export const tenantPersonalSchema = z.object({
  dateOfBirth: z.coerce.date().optional().nullable(),
  gender: z.enum(['male', 'female', 'other', 'prefer_not_to_say']).optional().nullable(),
  nationality: z.string().length(2, 'Use the 2-letter country code').optional().nullable(),
  stateOfResidence: z.string().max(60).optional().nullable(),
  lga: z.string().max(80).optional().nullable(),
  maritalStatus: z.enum(['single', 'married', 'divorced', 'widowed']).optional().nullable(),
});

export const tenantAddressSchema = z.object({
  addressLine1: z.string().min(4, 'Enter your address').max(200).optional().nullable(),
  addressLine2: z.string().max(200).optional().nullable(),
  city: z.string().min(2, 'Enter your city').max(100).optional().nullable(),
  countryId: z.string().length(2).optional().nullable(),
});

export const tenantNextOfKinSchema = z.object({
  nokName: z.string().min(2, "Enter your next of kin's name").max(120).optional().nullable(),
  nokPhone: phoneSchema.optional().nullable(),
  nokRelationship: z.string().min(2, 'Describe your relationship').max(60).optional().nullable(),
});

export const tenantEmploymentSchema = z.object({
  employmentStatus: z
    .enum(['employed', 'self_employed', 'business_owner', 'student', 'retired', 'unemployed'])
    .optional()
    .nullable(),
  employmentType: z
    .enum(['full_time', 'part_time', 'contract', 'freelance', 'internship'])
    .optional()
    .nullable(),
  employerName: z.string().max(120).optional().nullable(),
  jobTitle: z.string().max(120).optional().nullable(),
  yearsInEmployment: z.string().max(20).optional().nullable(),
  yearlyIncome: z.coerce.number().finite().nonnegative().optional().nullable(),
});

export const tenantFinancialSchema = z.object({
  otherIncomeSources: z.string().max(500).optional().nullable(),
});

export const tenantGuarantorSchema = z.object({
  guarantorName: z.string().max(120).optional().nullable(),
  guarantorPhone: phoneSchema.optional().nullable(),
  guarantorEmail: emailSchema.optional().nullable(),
  guarantorRelationship: z.string().max(60).optional().nullable(),
  guarantorAddress: z.string().max(200).optional().nullable(),
  guarantorOccupation: z.string().max(120).optional().nullable(),
  guarantorEmployer: z.string().max(120).optional().nullable(),
});

export const tenantRentalPreferencesSchema = z.object({
  preferredState: z.string().max(60).optional().nullable(),
  preferredBedrooms: z.coerce.number().int().min(0).max(20).optional().nullable(),
  maxMonthlyBudget: z.coerce.number().finite().nonnegative().optional().nullable(),
  preferredMoveInDate: z.coerce.date().optional().nullable(),
  pendingLeaseDuration: z.enum(['6_months', '1_year', '2_years']).optional().nullable(),
  occupants: z.coerce.number().int().min(1).max(50).optional().nullable(),
  hasPets: z.boolean().optional().nullable(),
  petsDetail: z.string().max(300).optional().nullable(),
});

/** One row of residential history. */
export const tenantAddressEntrySchema = z.object({
  addressLine1: z.string().min(4, 'Enter the address').max(200),
  addressLine2: z.string().max(200).optional().nullable(),
  city: z.string().min(2, 'Enter the city').max(100),
  state: z.string().max(60).optional().nullable(),
  moveInDate: z.coerce.date().optional().nullable(),
  moveOutDate: z.coerce.date().optional().nullable(),
  landlordName: z.string().max(120).optional().nullable(),
  landlordPhone: phoneSchema.optional().nullable(),
  reasonForLeaving: z.string().max(300).optional().nullable(),
  isCurrent: z.boolean().optional(),
});

/** One emergency contact. */
export const tenantEmergencyContactSchema = z.object({
  name: z.string().min(2, 'Enter their name').max(120),
  relationship: z.string().min(2, 'Describe your relationship').max(60),
  phone: phoneSchema,
  email: emailSchema.optional().nullable(),
  address: z.string().max(200).optional().nullable(),
  isPrimary: z.boolean().optional(),
});

/** Array payloads replace the caller's existing rows wholesale. */
export const tenantAddressListSchema = z.array(tenantAddressEntrySchema).max(5);
export const tenantEmergencyContactListSchema = z.array(tenantEmergencyContactSchema).max(3);

export type TenantPersonalInput = z.infer<typeof tenantPersonalSchema>;
export type TenantAddressInput = z.infer<typeof tenantAddressSchema>;
export type TenantNextOfKinInput = z.infer<typeof tenantNextOfKinSchema>;
export type TenantEmploymentInput = z.infer<typeof tenantEmploymentSchema>;
export type TenantFinancialInput = z.infer<typeof tenantFinancialSchema>;
export type TenantGuarantorInput = z.infer<typeof tenantGuarantorSchema>;
export type TenantRentalPreferencesInput = z.infer<typeof tenantRentalPreferencesSchema>;
export type TenantAddressEntryInput = z.infer<typeof tenantAddressEntrySchema>;
export type TenantEmergencyContactInput = z.infer<typeof tenantEmergencyContactSchema>;

export type OnboardingLocationInput = z.infer<typeof onboardingLocationSchema>;
export type OnboardingContactInput = z.infer<typeof onboardingContactSchema>;
export type OnboardingPhoneVerifyInput = z.infer<typeof onboardingPhoneVerifySchema>;
export type OnboardingIdentityInput = z.infer<typeof onboardingIdentitySchema>;
export type OnboardingEmploymentInput = z.infer<typeof onboardingEmploymentSchema>;
export type OnboardingGuarantorInput = z.infer<typeof onboardingGuarantorSchema>;
export type OnboardingRentalApplicationInput = z.infer<typeof onboardingRentalApplicationSchema>;

// Landlord — Steps 4 & 5

export const onboardingLandlordProfileSchema = z.object({
  legalEntityType: z.enum(['individual', 'joint', 'company']),
  legalName: z.string().min(2, 'Enter the legal name').max(200),
  jointOwnerNames: z.string().max(500).optional(),
  jointOwnerEmails: z.string().max(1000).optional(),
  companyName: z.string().max(200).optional(),
  companyRegistrationNumber: z.string().max(80).optional(),
  primaryPhone: phoneSchema,
  contactEmail: emailSchema,
  mailingAddress: z.string().min(4).max(300),
  // Tax identifiers are verified through the provider flow, never typed into
  // onboarding and persisted on the landlord profile.
  taxIdType: z.enum(['tin', 'nin', 'other']).optional().nullable(),
  taxNumber: z.string().max(30).optional(),
}).superRefine((value, ctx) => {
  if (value.legalEntityType === 'joint' && !value.jointOwnerNames?.trim()) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['jointOwnerNames'], message: 'Add at least one co-owner.' });
  }
  if (value.legalEntityType === 'company' && !value.companyRegistrationNumber?.trim()) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['companyRegistrationNumber'], message: 'Enter the CAC registration number.' });
  }
});

export const onboardingLandlordSettlementSchema = z.object({
  accountName: z.string().min(2).max(120),
  bankName: z.string().min(2).max(80),
  bankCode: z.string().regex(/^\d{3,6}$/, 'Choose your bank from the list').optional(),
  accountNumber: z.string().regex(/^\d{10,12}$/, 'NUBAN must be 10–12 digits'),
  targetMonthlyRent: z.coerce.number().finite().nonnegative().optional(),
  targetAnnualRent: z.coerce.number().finite().nonnegative().optional(),
  securityDeposit: z.coerce.number().finite().nonnegative().optional(),
  preferredLeaseDuration: z.enum(['6m', '12m', '24m', 'flexible']).optional(),
  commissionConsent: z.literal(true, { errorMap: () => ({ message: 'You must acknowledge the fee terms' }) }),
});

/**
 * Partial update of a landlord's rent-collection settings. Every field is
 * optional so a single toggle can be patched on its own; the route rejects a
 * body with no recognised keys so an empty PATCH can't masquerade as a save.
 *
 * The split is capped at 50%: above that the maintenance reserve outweighs the
 * owner's own payout, which is never a legitimate configuration.
 */
export const accountSettingsSchema = z
  .object({
    paystackInvoicingEnabled: z.boolean().optional(),
    paymentRemindersEnabled: z.boolean().optional(),
    stampDutySurchargeEnabled: z.boolean().optional(),
    escrowSplitPercent: z.number().int().min(0, 'Split cannot be negative').max(50, 'Split cannot exceed 50%').optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'No settings to update',
  });

// Saved rent-forecast scenarios. `assumptions` is passed through as-is: the
// builder owns that shape, and pinning it here would mean a migration every
// time the builder gains a field.
export const rentScenarioSchema = z.object({
  name: z.string().trim().min(1, 'Give the scenario a name').max(120),
  assumptions: z.record(z.unknown()),
});

export const autoPayMandateSchema = z.object({
  agreementId: z.string().min(1).optional(),
  enabled: z.boolean().optional(),
  execDay: z.number().int().min(1, 'Day must be between 1 and 28').max(28, 'Day must be between 1 and 28').optional(),
  amountStrategy: z.enum(['fixed', 'percentage_of_income', 'custom']).optional(),
  threshold: z.number().int().min(0).nullable().optional(),
});

// TOTP codes are exactly six digits — reject anything else before touching the
// secret, so a malformed body never costs a bcrypt/HMAC round trip.
export const mfaCodeSchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code from your authenticator app'),
});

// Agent — Steps 4–7

export const onboardingAgentProfileSchema = z.object({
  legalName: z.string().min(2).max(200),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').optional(),
  homeAddress: z.string().min(4).max(300).optional(),
  businessPhone: phoneSchema,
  corporateEmail: z.string().email('Enter a valid corporate email').optional(),
  // Kept for legacy clients and existing records. The agent workspace setup
  // no longer forces an emergency contact into the public profile step.
  emergencyContactName: z.string().min(2).max(120).optional(),
  emergencyContactPhone: phoneSchema.optional(),
  emergencyContactRelationship: z.string().min(2).max(60).optional(),
});

export const onboardingAgentLicenseSchema = z.object({
  // Professional credentials are conditional. Independent agents may not hold
  // a broker licence, and REDAN membership is not a universal requirement.
  board: z.string().min(2, 'Enter the issuing professional body').max(60).optional(),
  licenseNumber: z.string().min(2, 'Enter the registration or membership number').max(60).optional(),
  certificateFileName: z.string().max(200).optional(),
  isAgency: z.boolean().optional(),
  agencyName: z.string().max(200).optional(),
  agencyRegistrationNumber: z.string().max(80).optional(),
  cacDocumentFileName: z.string().max(200).optional(),
  indemnityPolicyNumber: z.string().max(60).optional(),
  indemnityExpiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').optional(),
  codeOfConductConsent: z.literal(true, { errorMap: () => ({ message: 'Background & code of conduct assent is required' }) }),
}).superRefine((value, ctx) => {
  if (value.isAgency && !value.agencyName?.trim()) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['agencyName'], message: 'Enter the agency legal name.' });
  }
  if (value.isAgency && !value.agencyRegistrationNumber?.trim()) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['agencyRegistrationNumber'], message: 'Enter the CAC registration number.' });
  }
});

export const onboardingAgentTerritorySchema = z.object({
  operationalTerritories: z.array(z.string().min(2)).min(1, 'Select at least one territory'),
  // Property focus is collected in the services stage. Keep this optional at
  // the territory endpoint so operators can save a location first without
  // duplicating that requirement.
  focusAreas: z.array(z.string().min(2)).default([]),
  activeListingsCount: z.coerce.number().int().nonnegative().optional(),
});

export const onboardingAgentSettlementSchema = z.object({
  bankName: z.string().min(2).max(80),
  bankCode: z.string().regex(/^\d{3,6}$/, 'Choose your bank from the list').optional(),
  accountName: z.string().min(2).max(120),
  accountNumber: z.string().regex(/^\d{10,12}$/, 'NUBAN must be 10–12 digits'),
  commissionSplitPercent: z.coerce.number().min(0).max(100).optional(),
  subscriptionTier: z.string().max(40).optional(),
  primaryDeviceOs: z.enum(['ios', 'android', 'both']).optional(),
  crmNotes: z.string().max(500).optional(),
});

// Estate Manager — Steps 4–6

export const onboardingEstateProfileSchema = z.object({
  legalEntityName: z.string().min(2).max(200),
  isCorporate: z.boolean().optional(),
  cacTinNumber: z.string().min(5).max(30).optional(),
  professionalCredentialNumber: z.string().min(2).max(60).optional(),
  professionalCredentialBoard: z.string().max(60).optional(),
  officeAddress: z.string().min(4).max(300),
  businessPhone: phoneSchema.optional(),
  emergencyHotline: phoneSchema.optional(),
});

export const onboardingEstateAuthoritySchema = z.object({
  hasManagementAgreement: z.boolean(),
  agreementFileName: z.string().max(200).optional(),
  evictionAuthority: z.boolean(),
  evictionAuthorityNote: z.string().max(500).optional(),
  minIncomeThreshold: z.coerce.number().finite().nonnegative().optional(),
  guarantorRequirementNote: z.string().max(500).optional(),
});

export const onboardingEstateRemittanceSchema = z.object({
  trustBankName: z.string().min(2).max(80),
  trustBankCode: z.string().regex(/^\d{3,6}$/, 'Choose the bank from the list').optional(),
  trustAccountName: z.string().min(2).max(120),
  trustAccountNumber: z.string().regex(/^\d{10,12}$/, 'NUBAN must be 10–12 digits'),
  remittanceCycle: z.enum(['instant', 'monthly', 'annual']),
  managementFeeType: z.enum(['percent', 'flat']).optional(),
  managementFeeValue: z.coerce.number().finite().nonnegative().optional(),
  whtInstructionAcknowledged: z.boolean().optional(),
});

export type OnboardingLandlordProfileInput = z.infer<typeof onboardingLandlordProfileSchema>;
export type OnboardingLandlordSettlementInput = z.infer<typeof onboardingLandlordSettlementSchema>;
export type AccountSettingsInput = z.infer<typeof accountSettingsSchema>;
export type RentScenarioInput = z.infer<typeof rentScenarioSchema>;
export type AutoPayMandateInput = z.infer<typeof autoPayMandateSchema>;
export type MfaCodeInput = z.infer<typeof mfaCodeSchema>;
export type OnboardingAgentProfileInput = z.infer<typeof onboardingAgentProfileSchema>;
export type OnboardingAgentLicenseInput = z.infer<typeof onboardingAgentLicenseSchema>;
export type OnboardingAgentTerritoryInput = z.infer<typeof onboardingAgentTerritorySchema>;
export type OnboardingAgentSettlementInput = z.infer<typeof onboardingAgentSettlementSchema>;
export type OnboardingEstateProfileInput = z.infer<typeof onboardingEstateProfileSchema>;
export type OnboardingEstateAuthorityInput = z.infer<typeof onboardingEstateAuthoritySchema>;
export type OnboardingEstateRemittanceInput = z.infer<typeof onboardingEstateRemittanceSchema>;
