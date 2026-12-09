export type Amount = number | string | null;
export type UnitPhoto = { id: string; url: string; isCover: boolean; sortOrder: number };
export type Tenant = { id: string; fullName: string; email?: string; phone?: string | null; avatarUrl?: string | null };
export type UnitDetail = {
  id: string; unitNumber: string; buildingId: string | null; buildingName: string | null;
  type: string; unitCategory: string; floor: number | null; bedrooms: number; bathrooms: number; sizeSqm: Amount;
  categoryAttributes: Record<string, unknown> | null; rent: Amount; cautionDeposit: Amount; serviceCharge: Amount;
  pricePeriod: string | null; listingType: string; listingId: string | null;
  occupancy: string; occupancyState: string; status: string; rentalArrangement: string;
  leaseStartDate: string | null; leaseEndDate: string | null;
  lastMaintenanceDate: string | null; nextMaintenanceDate: string | null;
  currentTenant: Tenant | null; currentTenantId: string | null; canManage: boolean;
  building: { id: string; name: string; reference: string; streetAddress: string | null; houseNumber: string | null; city: string | null; state: string | null } | null;
  listing: { id: string; title: string; address: string; area: string; state: string } | null;
  listings: { id: string; title: string; status: string; listingType: string }[];
  images: UnitPhoto[];
};
export type TenancyRecord = {
  id: string; listingId: string; type: string; status: string; tenancyStatus: string;
  rentAmount: Amount; rentPeriod: string | null; cautionDeposit: Amount;
  startDate: string | null; endDate: string | null; createdAt: string;
  landlordSignedAt: string | null; tenantSignedAt: string | null; pdfUrl?: string | null;
  tenant: Tenant;
  moveRecords: { id: string; checkedInAt: string | null; checkedOutAt: string | null }[];
  transactions?: { id: string; amount: string; currency: string | null; type: string; status: string; paidAt: string | null; createdAt: string; description: string | null }[];
};
export type TenancyResponse = { data: TenancyRecord[]; pagination: { page: number; pages: number; pageSize: number; total: number; allCount: number }; hasOpenAgreement: boolean; canManage: boolean };
