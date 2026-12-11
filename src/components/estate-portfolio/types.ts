export type PortfolioTab = 'portfolio' | 'buildings' | 'units' | 'listings';

export type EstateOption = {
  id: string;
  title: string;
  address: string;
  city?: string | null;
  state?: string | null;
  status?: string;
};

export type PortfolioSummary = {
  totalBuildings: number;
  totalEstates: number;
  totalUnits: number;
  occupiedUnits: number;
  vacantUnits: number;
  reservedUnits: number;
  underMaintenanceUnits: number;
  occupancyRate: number;
  totalMonthlyRent: number;
};

export type BuildingUnitSummary = {
  id: string;
  status: string;
  occupancy: string;
  occupancyState: string;
  rent: string | number;
  currentTenantId?: string | null;
};

export type BuildingRecord = {
  id: string;
  organizationId: string;
  estateListingId: string | null;
  name: string;
  reference: string;
  category: string;
  purpose: string;
  description?: string | null;
  coverImageUrl?: string | null;
  gallery?: string[] | null;
  country: string;
  state?: string | null;
  lga?: string | null;
  city?: string | null;
  streetAddress?: string | null;
  houseNumber?: string | null;
  landmark?: string | null;
  postalCode?: string | null;
  coordinates?: { latitude?: number; longitude?: number } | null;
  configuration?: string | null;
  floors: number;
  blocks: number;
  expectedUnits: number;
  condition: string;
  constructionYear?: number | null;
  parkingCapacity: number;
  facilities?: string[] | null;
  sharedAmenities?: string[] | null;
  utilities?: { electricity?: string; water?: string; waste?: string } | null;
  security?: string[] | null;
  hasElevator: boolean;
  ownerName?: string | null;
  assignedManagerId?: string | null;
  responsibleStaff?: string[] | null;
  managementStartDate?: string | null;
  managementStatus: string;
  operationalStatus: string;
  isArchived: boolean;
  archivedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  estate?: EstateOption | null;
  units?: BuildingUnitSummary[];
  documents?: Array<{ id: string }>;
  maintenanceTickets?: Array<{
    id: string;
    title: string;
    priority: string;
    status: string;
  }>;
};

export type BuildingListResponse = {
  success: boolean;
  data: BuildingRecord[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
  summary: PortfolioSummary;
  attentionBuildings: Array<{
    id: string;
    name: string;
    reference: string;
    operationalStatus: string;
    updatedAt: string;
    estate?: { title: string } | null;
    _count: { units: number; maintenanceTickets: number };
  }>;
  recentActivity: Array<{
    id: string;
    action: string;
    summary: string;
    createdAt: string;
    building: { id: string; name: string };
  }>;
};

export type UnitRecord = {
  id: string;
  buildingId?: string | null;
  buildingName?: string | null;
  unitNumber: string;
  floor?: number | null;
  type: string;
  listingType?: string;
  unitCategory?: string;
  bedrooms: number;
  bathrooms: number;
  sizeSqm?: number | string | null;
  rent: number | string;
  pricePeriod?: string | null;
  cautionDeposit?: number | string | null;
  serviceCharge?: number | string | null;
  status: string;
  occupancy: string;
  occupancyState: string;
  isListed: boolean;
  listing?: { id: string; title: string; address?: string | null; status?: string } | null;
  images?: Array<{ id: string; url: string; isCover: boolean; sortOrder: number; publishApproved?: boolean; category?: string }>;
  building?: { id: string; name: string; reference: string; estateListingId?: string | null; coverImageUrl?: string | null; streetAddress?: string | null; city?: string | null; state?: string | null } | null;
  currentTenant?: {
    id: string;
    fullName?: string | null;
    email: string;
    phone?: string | null;
    avatarUrl?: string | null;
  } | null;
  leaseStartDate?: string | null;
  leaseEndDate?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type UnitsResponse = {
  success: boolean;
  data: UnitRecord[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
};

export type ListingRecord = {
  id: string;
  createdAt: string;
  listing: {
    id: string;
    title: string;
    description?: string | null;
    updatedAt: string;
    unit?: { id: string; unitNumber: string; occupancy: string; occupancyState: string; status: string; building?: { id: string; name: string } | null } | null;
    address: string;
    city?: string | null;
    state?: string | null;
    listingType: string;
    propertyType?: string | null;
    price: string | number;
    pricePeriod?: string | null;
    status: string;
    viewsCount?: number;
    publishedAt?: string | null;
    expiresAt?: string | null;
    images?: Array<{ url: string }>;
    verification?: { overallStatus: string; currentLayer: number } | null;
    units?: Array<{
      id: string;
      unitNumber: string;
      occupancy: string;
      occupancyState: string;
      status: string;
      isListed: boolean;
    }>;
    _count?: { applications: number };
  };
};

export type ListingsResponse = {
  success: boolean;
  data: ListingRecord[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
  summary: Record<string, number>;
};

export type BuildingDetailResponse = {
  success: boolean;
  data: {
    building: Omit<BuildingRecord, 'units' | 'documents' | 'maintenanceTickets'> & {
      assignedManagerName?: string | null;
      estate?: (EstateOption & { status?: string }) | null;
      units: UnitRecord[];
      documents: Array<{
        id: string;
        name: string;
        type: string;
        url: string;
        publicId?: string | null;
        mimeType?: string | null;
        sizeBytes?: string | null;
        uploadedByName?: string | null;
        createdAt: string;
      }>;
      inspections: Array<{
        id: string;
        title: string;
        scheduledFor?: string | null;
        completedAt?: string | null;
        status: string;
        inspectorName?: string | null;
        notes?: string | null;
        createdAt: string;
      }>;
      maintenanceTickets: Array<{
        id: string;
        title: string;
        description?: string | null;
        category: string;
        priority: string;
        status: string;
        createdAt: string;
        assignedToUser?: { id: string; fullName: string; email: string } | null;
        raisedByUser?: { id: string; fullName: string; email: string } | null;
        listing?: { unit?: { id: string; unitNumber: string } | null } | null;
      }>;
      activity: Array<{
        id: string;
        action: string;
        summary: string;
        createdAt: string;
        actorId?: string | null;
        actorName?: string | null;
      }>;
    };
    permissions: { canManage: boolean; canViewFinancials: boolean };
    financials: {
      agreementCount: number;
      scheduleCount: number;
      totals: Array<{ currency: string; totalDue: number; outstanding: number; collectionRate: number | null; collected: number }>;
      transactions: Array<{ id: string; reference: string | null; amount: string; currency: string | null; status: string; paidAt: string | null; createdAt: string; unitNumber: string | null }>;
    } | null;
    metrics: {
      totalUnits: number;
      occupiedUnits: number;
      vacantUnits: number;
      reservedUnits: number;
      maintenanceUnits: number;
      occupancyRate: number;
      expectedMonthlyRent: number;
      occupiedMonthlyRent: number;
      collectedKobo: number;
      transactionCount: number;
      agreementCount: number;
      openMaintenance: number;
    };
    staff: Array<{
      id: string;
      role: string;
      user: { id: string; fullName: string; email: string; avatarUrl?: string | null } | null;
    }>;
  };
};
