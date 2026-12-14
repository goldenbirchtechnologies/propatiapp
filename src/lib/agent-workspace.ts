import { cache } from 'react';
import { prisma } from '@/lib/prisma';
import { matchesAgentPermission } from '@/lib/agent-permissions';

/**
 * Agent property workspace resolver.
 *
 * The platform stores managed estates in two shapes:
 *  - registry properties (Property + Space) assigned through AgentPropertyAssignment
 *  - marketplace listings (Listing + Unit) assigned through AgentAssignment
 *
 * Both are normalised here so the agent workspace can treat an estate and its
 * units uniformly, while every capability is derived from the mandate record
 * the owner actually granted.
 */

export const CAPABILITIES = {
  viewProperty: 'view_property',
  editProperty: 'edit_property',
  manageUnits: 'manage_units',
  viewDocuments: 'view_documents',
  manageDocuments: 'manage_documents',
  contactOwner: 'contact_owner',
  manageInspections: 'manage_inspections',
  addListings: 'add_listings',
  editListings: 'edit_listings',
  publishListings: 'publish_listings',
  viewInquiries: 'view_inquiries',
  viewApplications: 'view_applications',
  manageTenancy: 'manage_tenancy',
  viewFinancials: 'view_financials',
  negotiateTerms: 'negotiate_terms',
  viewAnalytics: 'view_analytics',
  manageTeam: 'manage_team',
} as const;

export type Capability = (typeof CAPABILITIES)[keyof typeof CAPABILITIES];

const CAPABILITY_ALIASES: Record<Capability, string[]> = {
  view_property: ['view_property', 'view_properties', 'view_listing', 'view_listings'],
  edit_property: ['edit_property', 'manage_property', 'edit_property_information', 'edit_properties'],
  manage_units: ['manage_units', 'edit_units', 'add_units', 'manage_unit_inventory'],
  view_documents: ['view_documents', 'view_property_documents'],
  manage_documents: ['manage_documents', 'upload_documents', 'upload_marketing_media', 'download_permitted_documents'],
  contact_owner: ['contact_owner', 'communicate_with_owner', 'owner_communication'],
  manage_inspections: ['manage_inspections', 'schedule_viewings', 'schedule_inspections', 'view_viewings'],
  add_listings: ['add_listings', 'create_listing', 'create_marketing_listing'],
  edit_listings: ['edit_listings', 'edit_marketing_content'],
  publish_listings: ['publish_listings', 'publish_listing'],
  view_inquiries: ['view_inquiries', 'view_leads', 'manage_leads'],
  view_applications: ['view_applications', 'add_screening_notes', 'recommend_application_decision'],
  manage_tenancy: ['manage_tenancy', 'generate_agreements', 'manage_tenants', 'manage_leases'],
  view_financials: ['view_financials', 'view_financial_information', 'record_payments'],
  negotiate_terms: ['negotiate_terms', 'negotiate', 'negotiate_pricing'],
  view_analytics: ['view_analytics', 'view_reports'],
  manage_team: ['manage_team'],
};

const CAPABILITY_LABELS: Record<Capability, string> = {
  view_property: 'View property',
  edit_property: 'Edit property information',
  manage_units: 'Manage units',
  view_documents: 'View documents',
  manage_documents: 'Upload and manage documents',
  contact_owner: 'Contact owner',
  manage_inspections: 'Manage inspections & viewings',
  add_listings: 'Create marketplace listings',
  edit_listings: 'Edit listing details',
  publish_listings: 'Publish listings',
  view_inquiries: 'View enquiries',
  view_applications: 'View applications',
  manage_tenancy: 'Manage tenancy & leases',
  view_financials: 'View financial information',
  negotiate_terms: 'Negotiate terms',
  view_analytics: 'View performance analytics',
  manage_team: 'Manage team',
};

export interface PermissionSet {
  granted: string[];
  capabilities: Capability[];
  restrictedUnitIds: string[];
  can: (capability: Capability) => boolean;
  unitInScope: (unitId: string) => boolean;
  labels: string[];
}

export function jsonStrings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

export function buildPermissionSet(permissions: unknown, unitIds: unknown): PermissionSet {
  const granted = jsonStrings(permissions);
  const restrictedUnitIds = jsonStrings(unitIds);
  const capabilities: Capability[] = [];
  for (const [capability, aliases] of Object.entries(CAPABILITY_ALIASES) as [Capability, string[]][]) {
    if (matchesAgentPermission(granted, ...aliases)) capabilities.push(capability);
  }
  if (!capabilities.includes('view_property')) capabilities.unshift('view_property');
  return {
    granted,
    capabilities,
    restrictedUnitIds,
    can: (capability) => capabilities.includes(capability),
    unitInScope: (unitId) => restrictedUnitIds.length === 0 || restrictedUnitIds.includes(unitId),
    labels: capabilities.map((capability) => CAPABILITY_LABELS[capability]),
  };
}

export function capabilityLabel(capability: Capability): string {
  return CAPABILITY_LABELS[capability];
}

const ACTIVE_WINDOW = () => {
  const now = new Date();
  return {
    status: 'active',
    OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: now } }],
    AND: [{ OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: now } }] }],
  };
};

const toNumber = (value: unknown): number =>
  Number.isFinite(Number(value)) ? Number(value) : 0;

const iso = (value: Date | null | undefined): string | null => (value ? value.toISOString() : null);

export interface WorkspaceUnit {
  id: string;
  estateId: string;
  kind: 'space' | 'unit';
  ref: string;
  name: string;
  type: string;
  category: string;
  floor: string | null;
  rent: number;
  pricePeriod: string | null;
  status: string;
  occupancy: 'VACANT' | 'OCCUPIED';
  isListed: boolean;
  listingId: string | null;
  listingStatus: string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  sizeSqm: number | null;
  photo: string | null;
  tenant: { id: string; fullName: string | null; email: string; phone?: string | null } | null;
  leaseStartDate: string | null;
  leaseEndDate: string | null;
  managed: boolean;
  description: string | null;
  amenities: string[];
  attributes: Record<string, unknown> | null;
}

export interface EstateListing {
  id: string;
  title: string;
  status: string;
  listingType: string;
  price: number;
  pricePeriod: string | null;
  address: string;
  unitIds: string[];
  viewsCount: number;
  createdAt: string;
  publishedAt: string | null;
  slug: string | null;
}

export interface AgentEstate {
  id: string;
  kind: 'property' | 'listing';
  propertyId: string | null;
  listingId: string | null;
  name: string;
  category: string;
  subtype: string | null;
  listingType: string | null;
  description: string | null;
  address: string;
  area: string;
  state: string;
  city: string | null;
  postalCode: string | null;
  coverImage: string | null;
  photos: { id: string; url: string; isCover: boolean }[];
  amenities: string[];
  facilities: Record<string, unknown> | null;
  physicalAttributes: Record<string, unknown> | null;
  coordinates: unknown;
  verificationStatus: string;
  verificationTier: string | null;
  status: string;
  viewsCount: number;
  createdAt: string;
  owner: { id: string; fullName: string | null; email: string; phone: string | null; avatarUrl: string | null } | null;
  agentOfRecord: { id: string; fullName: string | null; email: string; phone: string | null } | null;
  mandate: {
    type: 'exclusive' | 'cobrokered' | 'direct';
    status: string;
    scope: string;
    effectiveFrom: string | null;
    effectiveUntil: string | null;
    acceptedAt: string | null;
    createdAt: string;
    assignmentIds: string[];
    unitRestriction: string[];
    permissions: string[];
  };
  permissions: PermissionSet;
  units: WorkspaceUnit[];
  listings: EstateListing[];
  stats: {
    totalUnits: number;
    vacantUnits: number;
    occupiedUnits: number;
    listedUnits: number;
    unlistedUnits: number;
    activeListings: number;
    occupancyRate: number;
    pendingInspections: number;
    openApplications: number;
  };
}

function emptyMandate(): AgentEstate['mandate'] {
  return {
    type: 'cobrokered',
    status: 'inactive',
    scope: 'specific',
    effectiveFrom: null,
    effectiveUntil: null,
    acceptedAt: null,
    createdAt: new Date().toISOString(),
    assignmentIds: [],
    unitRestriction: [],
    permissions: [],
  };
}

function unitFromSpace(space: any, estateId: string, scope: PermissionSet): WorkspaceUnit {
  const activeListing = (space.listings ?? []).find((listing: any) => listing.status === 'active') ?? (space.listings ?? [])[0] ?? null;
  const occupied = space.operationalStatus === 'occupied';
  const attrs = (space.attributes as Record<string, unknown> | null) ?? null;
  return {
    id: space.id,
    estateId,
    kind: 'space',
    ref: space.identifier,
    name: space.name || space.identifier,
    type: space.category?.spaceType ?? 'space',
    category: space.category?.spaceType ?? 'space',
    floor: typeof attrs?.floor === 'string' ? (attrs.floor as string) : null,
    rent: toNumber(activeListing?.price),
    pricePeriod: activeListing?.pricePeriod ?? null,
    status: space.operationalStatus,
    occupancy: occupied ? 'OCCUPIED' : 'VACANT',
    isListed: (space.listings ?? []).some((listing: any) => listing.status === 'active'),
    listingId: activeListing?.id ?? null,
    listingStatus: activeListing?.status ?? null,
    bedrooms: typeof attrs?.bedrooms === 'number' ? (attrs.bedrooms as number) : null,
    bathrooms: typeof attrs?.bathrooms === 'number' ? (attrs.bathrooms as number) : null,
    sizeSqm: typeof attrs?.sizeSqm === 'number' ? (attrs.sizeSqm as number) : null,
    photo: space.photos?.[0]?.url ?? null,
    tenant: space.currentTenant ?? null,
    leaseStartDate: iso(space.leaseStartDate),
    leaseEndDate: iso(space.leaseEndDate),
    managed: scope.unitInScope(space.id),
    description: typeof attrs?.description === 'string' ? (attrs.description as string) : null,
    amenities: jsonStrings(space.amenities),
    attributes: attrs,
  };
}

function unitFromUnit(unit: any, estateId: string, scope: PermissionSet): WorkspaceUnit {
  return {
    id: unit.id,
    estateId,
    kind: 'unit',
    ref: unit.unitNumber,
    name: unit.buildingName ? `${unit.buildingName} · ${unit.unitNumber}` : unit.unitNumber,
    type: unit.type,
    category: unit.unitCategory ?? unit.type,
    floor: typeof unit.categoryAttributes?.floor === 'string' ? unit.categoryAttributes.floor : null,
    rent: toNumber(unit.rent),
    pricePeriod: unit.pricePeriod ?? null,
    status: unit.status,
    occupancy: unit.occupancy === 'OCCUPIED' ? 'OCCUPIED' : 'VACANT',
    isListed: Boolean(unit.isListed) || Boolean(unit.listingId),
    listingId: unit.listingId ?? null,
    listingStatus: unit.listing?.status ?? null,
    bedrooms: unit.bedrooms ?? null,
    bathrooms: unit.bathrooms ?? null,
    sizeSqm: unit.sizeSqm ? toNumber(unit.sizeSqm) : null,
    photo: unit.images?.[0]?.url ?? null,
    tenant: unit.currentTenant ?? null,
    leaseStartDate: iso(unit.leaseStartDate),
    leaseEndDate: iso(unit.leaseEndDate),
    managed: scope.unitInScope(unit.id),
    description: typeof unit.categoryAttributes?.description === 'string' ? unit.categoryAttributes.description : null,
    amenities: jsonStrings(unit.categoryAttributes?.amenities),
    attributes: (unit.categoryAttributes as Record<string, unknown> | null) ?? null,
  };
}

function computeStats(units: WorkspaceUnit[], listings: EstateListing[], pendingInspections: number, openApplications: number): AgentEstate['stats'] {
  const totalUnits = units.length;
  const vacantUnits = units.filter((unit) => unit.occupancy === 'VACANT').length;
  const occupiedUnits = totalUnits - vacantUnits;
  const listedUnits = units.filter((unit) => unit.isListed).length;
  return {
    totalUnits,
    vacantUnits,
    occupiedUnits,
    listedUnits,
    unlistedUnits: totalUnits - listedUnits,
    activeListings: listings.filter((listing) => listing.status === 'active').length,
    occupancyRate: totalUnits === 0 ? 0 : Math.round((occupiedUnits / totalUnits) * 100),
    pendingInspections,
    openApplications,
  };
}

async function loadPropertyEstate(userId: string, id: string): Promise<AgentEstate | null> {
  const assignment = await prisma.agentPropertyAssignment.findFirst({
    where: { agentId: userId, propertyId: id, ...ACTIVE_WINDOW() },
    include: {
      property: {
        include: {
          owner: { select: { id: true, fullName: true, email: true, phone: true, avatarUrl: true } },
          photos: { orderBy: [{ isCover: 'desc' }, { sortOrder: 'asc' }] },
          spaces: {
            orderBy: { identifier: 'asc' },
            include: {
              category: { select: { spaceType: true, categoryName: true } },
              currentTenant: { select: { id: true, fullName: true, email: true, phone: true } },
              photos: { orderBy: { sortOrder: 'asc' }, take: 1 },
              listings: { select: { id: true, title: true, status: true, listingType: true, price: true, pricePeriod: true, viewsCount: true, createdAt: true }, orderBy: { createdAt: 'desc' } },
            },
          },
        },
      },
    },
  });
  if (!assignment) return null;

  const property = assignment.property as any;
  const permissions = buildPermissionSet(assignment.permissions, assignment.unitIds);
  const spaces: WorkspaceUnit[] = (property.spaces ?? []).map((space: any) => unitFromSpace(space, property.id, permissions));

  const listingRows = await prisma.listing.findMany({
    where: { OR: [{ propertyId: property.id }, { space: { propertyId: property.id } }] },
    include: { images: { where: { isCover: true }, take: 1 } },
    orderBy: { createdAt: 'desc' },
  });

  const listingIds = listingRows.map((listing) => listing.id);
  const [pendingInspections, openApplications] = await Promise.all([
    listingIds.length
      ? prisma.inspectionBooking.count({ where: { listingId: { in: listingIds }, status: { in: ['pending', 'confirmed'] } } })
      : Promise.resolve(0),
    listingIds.length
      ? prisma.application.count({ where: { listingId: { in: listingIds }, status: 'pending' } })
      : Promise.resolve(0),
  ]);

  const listings: EstateListing[] = listingRows.map((listing) => ({
    id: listing.id,
    title: listing.title,
    status: listing.status,
    listingType: listing.listingType,
    price: toNumber(listing.price),
    pricePeriod: listing.pricePeriod,
    address: listing.address,
    unitIds: [],
    viewsCount: listing.viewsCount,
    createdAt: listing.createdAt.toISOString(),
    publishedAt: listing.status === 'active' ? listing.updatedAt.toISOString() : null,
    slug: null,
  }));

  const units = spaces.length
    ? spaces
    : (await prisma.unit.findMany({ where: { listingId: { in: listingIds } }, include: { currentTenant: { select: { id: true, fullName: true, email: true, phone: true } }, images: { take: 1 }, listing: { select: { status: true } } } }))
        .map((unit) => unitFromUnit(unit, property.id, permissions));

  return {
    id: property.id,
    kind: 'property',
    propertyId: property.id,
    listingId: null,
    name: property.name,
    category: property.category,
    subtype: property.subtype,
    listingType: listingRows[0]?.listingType ?? null,
    description: property.description,
    address: property.address,
    area: property.city,
    state: property.state,
    city: property.city,
    postalCode: null,
    coverImage: property.photos?.find((photo: any) => photo.isCover)?.url ?? property.photos?.[0]?.url ?? null,
    photos: (property.photos ?? []).map((photo: any) => ({ id: photo.id, url: photo.url, isCover: photo.isCover })),
    amenities: jsonStrings(property.facilities),
    facilities: (property.facilities as Record<string, unknown> | null) ?? null,
    physicalAttributes: (property.physicalAttributes as Record<string, unknown> | null) ?? null,
    coordinates: property.coordinates,
    verificationStatus: property.verificationStatus,
    verificationTier: null,
    status: property.onboardingStatus,
    viewsCount: listingRows.reduce((total, listing) => total + listing.viewsCount, 0),
    createdAt: property.createdAt.toISOString(),
    owner: property.owner ?? null,
    agentOfRecord: null,
    mandate: {
      type: assignment.scope === 'exclusive' ? 'exclusive' : 'cobrokered',
      status: assignment.status,
      scope: assignment.scope,
      effectiveFrom: iso(assignment.effectiveFrom),
      effectiveUntil: iso(assignment.effectiveUntil),
      acceptedAt: iso(assignment.acceptedAt),
      createdAt: assignment.createdAt.toISOString(),
      assignmentIds: [assignment.id],
      unitRestriction: jsonStrings(assignment.unitIds),
      permissions: permissions.granted,
    },
    permissions,
    units,
    listings,
    stats: computeStats(units, listings, pendingInspections, openApplications),
  };
}

async function loadListingEstate(userId: string, id: string): Promise<AgentEstate | null> {
  const listing = await prisma.listing.findFirst({
    where: {
      id,
      OR: [
        { agentId: userId },
        { assignments: { some: { agentId: userId, ...ACTIVE_WINDOW() } } },
      ],
    },
    include: {
      owner: { select: { id: true, fullName: true, email: true, phone: true, avatarUrl: true } },
      agent: { select: { id: true, fullName: true, email: true, phone: true } },
      images: { orderBy: [{ isCover: 'desc' }, { sortOrder: 'asc' }] },
      property: { select: { id: true, name: true, category: true, address: true, city: true, state: true } },
      units: {
        include: {
          currentTenant: { select: { id: true, fullName: true, email: true, phone: true } },
          images: { take: 1 },
          listing: { select: { status: true } },
        },
      },
      assignments: { where: { agentId: userId, ...ACTIVE_WINDOW() }, orderBy: { createdAt: 'desc' } },
    },
  });
  if (!listing) return null;

  const activeAssignment = listing.assignments[0] ?? null;
  const permissions = buildPermissionSet(
    listing.assignments.flatMap((assignment: any) => jsonStrings(assignment.permissions)),
    listing.assignments.flatMap((assignment: any) => jsonStrings(assignment.unitIds))
  );
  const units = (listing.units ?? []).map((unit: any) => unitFromUnit(unit, listing.id, permissions));

  const [pendingInspections, openApplications] = await Promise.all([
    prisma.inspectionBooking.count({ where: { listingId: listing.id, status: { in: ['pending', 'confirmed'] } } }),
    prisma.application.count({ where: { listingId: listing.id, status: 'pending' } }),
  ]);

  const listings: EstateListing[] = [{
    id: listing.id,
    title: listing.title,
    status: listing.status,
    listingType: listing.listingType,
    price: toNumber(listing.price),
    pricePeriod: listing.pricePeriod,
    address: listing.address,
    unitIds: units.map((unit) => unit.id),
    viewsCount: listing.viewsCount,
    createdAt: listing.createdAt.toISOString(),
    publishedAt: listing.status === 'active' ? listing.updatedAt.toISOString() : null,
    slug: null,
  }];

  const mandateType = listing.agentId === userId ? 'direct' : activeAssignment?.scope === 'exclusive' ? 'exclusive' : 'cobrokered';

  return {
    id: listing.id,
    kind: 'listing',
    propertyId: listing.propertyId ?? null,
    listingId: listing.id,
    name: listing.title,
    category: listing.propertyType ?? 'residential',
    subtype: listing.propertyType ?? null,
    listingType: listing.listingType,
    description: listing.description,
    address: listing.address,
    area: listing.area,
    state: listing.state,
    city: listing.city ?? null,
    postalCode: listing.postalCode ?? null,
    coverImage: listing.images?.[0]?.url ?? null,
    photos: (listing.images ?? []).map((image: any) => ({ id: image.id, url: image.url, isCover: image.isCover })),
    amenities: jsonStrings(listing.amenities),
    facilities: null,
    physicalAttributes: {
      bedrooms: listing.bedrooms,
      bathrooms: listing.bathrooms,
      toilets: listing.toilets,
      sizeSqm: listing.sizeSqm ? toNumber(listing.sizeSqm) : null,
      furnishing: listing.furnished ? 'furnished' : 'unfurnished',
      parkingSpaces: listing.parkingSpaces,
    },
    coordinates: listing.coordinates,
    verificationStatus: listing.verificationTier,
    verificationTier: listing.verificationTier,
    status: listing.status,
    viewsCount: listing.viewsCount,
    createdAt: listing.createdAt.toISOString(),
    owner: listing.owner ?? null,
    agentOfRecord: listing.agent ?? null,
    mandate: {
      type: mandateType,
      status: activeAssignment?.status ?? (listing.agentId === userId ? 'active' : 'inactive'),
      scope: activeAssignment?.scope ?? 'all',
      effectiveFrom: iso(activeAssignment?.effectiveFrom),
      effectiveUntil: iso(activeAssignment?.effectiveUntil),
      acceptedAt: iso(activeAssignment?.acceptedAt),
      createdAt: (activeAssignment?.createdAt ?? listing.createdAt).toISOString(),
      assignmentIds: listing.assignments.map((assignment: any) => assignment.id),
      unitRestriction: jsonStrings(activeAssignment?.unitIds),
      permissions: permissions.granted,
    },
    permissions,
    units,
    listings,
    stats: computeStats(units, listings, pendingInspections, openApplications),
  };
}

export async function loadAgentEstate(userId: string, id: string): Promise<AgentEstate | null> {
  const property = await loadPropertyEstate(userId, id);
  if (property) return property;
  return loadListingEstate(userId, id);
}

export interface PortfolioEstate {
  id: string;
  kind: 'property' | 'listing';
  name: string;
  category: string;
  listingType: string | null;
  address: string;
  area: string;
  state: string;
  coverImage: string | null;
  verificationStatus: string;
  status: string;
  mandateType: string;
  mandateStatus: string;
  mandateEffectiveUntil: string | null;
  permissionCount: number;
  permissionLabels: string[];
  capabilities: Capability[];
  unitCount: number;
  vacantUnitCount: number;
  occupiedUnitCount: number;
  listedUnitCount: number;
  activeListingCount: number;
  pendingInspectionCount: number;
  occupancyRate: number;
  owner: { id: string; fullName: string | null; email: string } | null;
  updatedAt: string;
  restrictedUnitCount: number;
}

export async function loadAgentPortfolio(userId: string): Promise<PortfolioEstate[]> {
  const bookingCount = {
    select: { inspectionBookings: { where: { status: { in: ['pending', 'confirmed'] } } } },
  };
  const listingSummary = { id: true, status: true, _count: bookingCount } as const;
  const [listingAssignments, propertyAssignments] = await Promise.all([
    prisma.agentAssignment.findMany({
      where: { agentId: userId, ...ACTIVE_WINDOW() },
      include: {
        listing: {
          include: {
            owner: { select: { id: true, fullName: true, email: true } },
            images: { orderBy: [{ isCover: 'desc' }, { sortOrder: 'asc' }], take: 1, select: { url: true } },
            units: { select: { id: true, occupancy: true, isListed: true } },
            _count: bookingCount,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.agentPropertyAssignment.findMany({
      where: { agentId: userId, ...ACTIVE_WINDOW() },
      include: {
        property: {
          include: {
            owner: { select: { id: true, fullName: true, email: true } },
            photos: { orderBy: [{ isCover: 'desc' }, { sortOrder: 'asc' }], take: 1, select: { url: true } },
            listings: { select: listingSummary },
            spaces: { select: { id: true, operationalStatus: true, listings: { select: listingSummary } } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const byProperty = new Map<string, PortfolioEstate>();

  for (const assignment of propertyAssignments) {
    const property = assignment.property;
    const scope = buildPermissionSet(assignment.permissions, assignment.unitIds);
    const spaces = property.spaces ?? [];
    // A listing can point at the property, a space, or both.
    const listings = Array.from(new Map(
      [...property.listings, ...spaces.flatMap((space) => space.listings)].map((item) => [item.id, item])
    ).values());
    const listed = spaces.filter((space) => (space.listings ?? []).some((listing) => listing.status === 'active')).length;
    const occupied = spaces.filter((space) => space.operationalStatus === 'occupied').length;
    byProperty.set(property.id, {
      id: property.id,
      kind: 'property',
      name: property.name,
      category: property.category,
      listingType: null,
      address: property.address,
      area: property.city,
      state: property.state,
      coverImage: property.photos?.[0]?.url ?? null,
      verificationStatus: property.verificationStatus,
      status: property.onboardingStatus,
      mandateType: assignment.scope === 'exclusive' ? 'exclusive' : 'cobrokered',
      mandateStatus: assignment.status,
      mandateEffectiveUntil: iso(assignment.effectiveUntil),
      permissionCount: scope.capabilities.length,
      permissionLabels: scope.labels,
      capabilities: scope.capabilities,
      unitCount: spaces.length,
      vacantUnitCount: spaces.length - occupied,
      occupiedUnitCount: occupied,
      listedUnitCount: listed,
      activeListingCount: listings.filter((listing) => listing.status === 'active').length,
      pendingInspectionCount: listings.reduce((sum, item) => sum + item._count.inspectionBookings, 0),
      occupancyRate: spaces.length === 0 ? 0 : Math.round((occupied / spaces.length) * 100),
      owner: property.owner ?? null,
      updatedAt: property.updatedAt.toISOString(),
      restrictedUnitCount: spaces.filter((space) => !scope.unitInScope(space.id)).length,
    });
  }

  for (const assignment of listingAssignments) {
    const listing = assignment.listing;
    const scope = buildPermissionSet(assignment.permissions, assignment.unitIds);
    const units = listing.units ?? [];
    const existing = listing.propertyId ? byProperty.get(listing.propertyId) : undefined;
    if (existing) continue;
    byProperty.set(listing.id, {
      id: listing.id,
      kind: 'listing',
      name: listing.title,
      category: listing.propertyType ?? 'residential',
      listingType: listing.listingType,
      address: listing.address,
      area: listing.area,
      state: listing.state,
      coverImage: listing.images?.[0]?.url ?? null,
      verificationStatus: listing.verificationTier,
      status: listing.status,
      mandateType: listing.agentId === userId ? 'direct' : assignment.scope === 'exclusive' ? 'exclusive' : 'cobrokered',
      mandateStatus: assignment.status,
      mandateEffectiveUntil: iso(assignment.effectiveUntil),
      permissionCount: scope.capabilities.length,
      permissionLabels: scope.labels,
      capabilities: scope.capabilities,
      unitCount: units.length,
      vacantUnitCount: units.filter((unit) => unit.occupancy !== 'OCCUPIED').length,
      occupiedUnitCount: units.filter((unit) => unit.occupancy === 'OCCUPIED').length,
      listedUnitCount: units.filter((unit) => unit.isListed).length,
      activeListingCount: listing.status === 'active' ? 1 : 0,
      pendingInspectionCount: listing._count?.inspectionBookings ?? 0,
      occupancyRate: units.length === 0 ? 0 : Math.round((units.filter((unit) => unit.occupancy === 'OCCUPIED').length / units.length) * 100),
      owner: listing.owner ?? null,
      updatedAt: listing.updatedAt.toISOString(),
      restrictedUnitCount: units.filter((unit) => !scope.unitInScope(unit.id)).length,
    });
  }

  return Array.from(byProperty.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** Request-scoped memoisation: layouts and pages load the same estate. */
export const getCachedAgentEstate = cache(loadAgentEstate);

export interface ActivityItem {
  id: string;
  at: string;
  title: string;
  description: string;
  kind: 'mandate' | 'listing' | 'inspection' | 'application' | 'agreement' | 'document' | 'maintenance' | 'unit';
}

export function estateListingIds(estate: AgentEstate): string[] {
  return Array.from(new Set(estate.listings.map((listing) => listing.id).concat(estate.listingId ? [estate.listingId] : [])));
}

export async function loadEstateDocuments(listingIds: string[]) {
  if (listingIds.length === 0) return [];
  return prisma.document.findMany({
    where: { listingId: { in: listingIds } },
    include: { uploadedBy: { select: { fullName: true } } },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
}

export async function loadEstateInspections(estate: AgentEstate, userId: string, unitId?: string) {
  const listingIds = estateListingIds(estate);
  if (listingIds.length === 0) return { bookings: [], viewings: [] };
  const [bookings, viewings] = await Promise.all([
    prisma.inspectionBooking.findMany({
      where: { listingId: { in: listingIds } },
      include: {
        visitor: { select: { id: true, fullName: true, email: true, phone: true } },
        listing: { select: { id: true, title: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
    prisma.agentViewing.findMany({
      where: { agentId: userId, listingId: { in: listingIds }, ...(unitId ? { unitId } : {}) },
      include: {
        lead: { select: { id: true, name: true, phone: true, email: true } },
        unit: { select: { id: true, unitNumber: true } },
        listing: { select: { id: true, title: true } },
      },
      orderBy: { startAt: 'desc' },
      take: 100,
    }),
  ]);
  return { bookings, viewings };
}

export async function loadEstateApplications(listingIds: string[]) {
  if (listingIds.length === 0) return [];
  return prisma.application.findMany({
    where: { listingId: { in: listingIds } },
    include: {
      tenant: { select: { id: true, fullName: true, email: true, phone: true } },
      listing: { select: { id: true, title: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
}

export async function loadEstateAgreements(listingIds: string[]) {
  if (listingIds.length === 0) return [];
  return prisma.agreement.findMany({
    where: { listingId: { in: listingIds } },
    include: {
      tenant: { select: { id: true, fullName: true, email: true, phone: true } },
      listing: { select: { id: true, title: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
}

export async function loadEstateConversations(listingIds: string[]) {
  if (listingIds.length === 0) return [];
  return prisma.conversation.findMany({
    where: { listingId: { in: listingIds } },
    orderBy: { lastMessageAt: 'desc' },
    take: 50,
  });
}

export async function loadEstateActivity(estate: AgentEstate, userId: string, unitId?: string): Promise<ActivityItem[]> {
  const listingIds = estateListingIds(estate);
  const [viewings, applications, agreements, documents, tickets] = await Promise.all([
    unitId
      ? prisma.agentViewing.findMany({ where: { agentId: userId, unitId }, orderBy: { createdAt: 'desc' }, take: 30, select: { id: true, title: true, status: true, startAt: true, createdAt: true } })
      : prisma.agentViewing.findMany({ where: { agentId: userId, listingId: { in: listingIds } }, orderBy: { createdAt: 'desc' }, take: 30, select: { id: true, title: true, status: true, startAt: true, createdAt: true } }),
    loadEstateApplications(listingIds),
    loadEstateAgreements(listingIds),
    loadEstateDocuments(listingIds),
    listingIds.length
      ? prisma.maintenanceTicket.findMany({ where: { listingId: { in: listingIds } }, orderBy: { createdAt: 'desc' }, take: 20, select: { id: true, title: true, status: true, createdAt: true } })
      : Promise.resolve([]),
  ]);

  const items: ActivityItem[] = [
    {
      id: `mandate-${estate.mandate.assignmentIds.join('-')}`,
      at: estate.mandate.acceptedAt ?? estate.mandate.createdAt,
      title: 'Mandate activated',
      description: `${estate.mandate.type === 'direct' ? 'Direct listing access' : 'Property mandate'} recorded with ${estate.mandate.permissions.length} permissions.`,
      kind: 'mandate',
    },
    ...estate.listings.map((listing) => ({
      id: `listing-${listing.id}`,
      at: listing.publishedAt ?? listing.createdAt,
      title: listing.status === 'active' ? 'Listing published' : 'Listing created',
      description: `${listing.title} · ${listing.status.replaceAll('_', ' ')}`,
      kind: 'listing' as const,
    })),
    ...viewings.map((viewing) => ({
      id: `viewing-${viewing.id}`,
      at: viewing.createdAt.toISOString(),
      title: 'Viewing scheduled',
      description: `${viewing.title ?? 'Inspection'} · ${viewing.status} · ${new Date(viewing.startAt).toLocaleString('en-NG')}`,
      kind: 'inspection' as const,
    })),
    ...applications.slice(0, 20).map((application) => ({
      id: `application-${application.id}`,
      at: application.createdAt.toISOString(),
      title: 'Application received',
      description: `${application.tenant?.fullName || application.tenant?.email || 'Applicant'} · ${application.status}`,
      kind: 'application' as const,
    })),
    ...agreements.slice(0, 20).map((agreement) => ({
      id: `agreement-${agreement.id}`,
      at: agreement.createdAt.toISOString(),
      title: 'Tenancy agreement recorded',
      description: `${agreement.type.replaceAll('_', ' ')} · ${agreement.status}`,
      kind: 'agreement' as const,
    })),
    ...documents.slice(0, 20).map((document) => ({
      id: `document-${document.id}`,
      at: document.createdAt.toISOString(),
      title: 'Document uploaded',
      description: `${document.name} · ${document.type}`,
      kind: 'document' as const,
    })),
    ...tickets.map((ticket) => ({
      id: `ticket-${ticket.id}`,
      at: ticket.createdAt.toISOString(),
      title: 'Maintenance ticket',
      description: `${ticket.title} · ${ticket.status}`,
      kind: 'maintenance' as const,
    })),
    ...(unitId
      ? estate.units.filter((unit) => unit.id === unitId).map((unit) => ({
          id: `unit-${unit.id}`,
          at: estate.createdAt,
          title: 'Unit registered',
          description: `${unit.ref} · ${unit.type.replaceAll('_', ' ')}`,
          kind: 'unit' as const,
        }))
      : []),
  ];

  return items
    .filter((item) => Boolean(item.at))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 60);
}

export function unitListingIds(estate: AgentEstate, unit: WorkspaceUnit): string[] {
  const ids = estateListingIds(estate);
  if (unit.listingId && !ids.includes(unit.listingId)) ids.push(unit.listingId);
  return ids;
}

export function unitById(estate: AgentEstate, unitId: string): WorkspaceUnit | null {
  return estate.units.find((unit) => unit.id === unitId) ?? null;
}

export function formatNaira(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return 'Not provided';
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(value);
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return 'Not provided';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not provided';
  return new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}
