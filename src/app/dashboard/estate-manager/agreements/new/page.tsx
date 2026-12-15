import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { userOrgIds } from '@/lib/org-scope';
import NewEstateAgreementClient, {
  type EstateAgreementOptions,
} from './NewEstateAgreementClient';

export const dynamic = 'force-dynamic';

const ACTIVE_AGREEMENT_STATUSES = [
  'draft',
  'pending_landlord',
  'pending_tenant',
  'tenant_signed',
  'landlord_signed',
  'fully_signed',
] as const;

export default async function NewEstateAgreementPage({
  searchParams,
}: {
  searchParams: Promise<{ listingId?: string; agreementTypeId?: string }>;
}) {
  const user = await getCurrentUserWithProfile();

  if (!user) redirect('/sign-in');
  if (user.role !== 'estate_manager') redirect(getRoleRedirectPath(user.role));

  const orgIds = await userOrgIds(user.id);
  const filters = await searchParams;

  const [orgListings, tenants, templates] = await Promise.all([
    orgIds.length
      ? prisma.orgListing.findMany({
          where: { orgId: { in: orgIds } },
          orderBy: { createdAt: 'desc' },
          include: {
            org: { select: { id: true, name: true } },
            listing: {
              select: {
                id: true,
                title: true,
                address: true,
                area: true,
                city: true,
                state: true,
                listingType: true,
                propertyType: true,
                price: true,
                pricePeriod: true,
                cautionDeposit: true,
                serviceCharge: true,
                bedrooms: true,
                bathrooms: true,
                sizeSqm: true,
                owner: {
                  select: {
                    id: true,
                    fullName: true,
                    email: true,
                    phone: true,
                    idVerified: true,
                    emailVerified: true,
                    phoneVerified: true,
                  },
                },
                images: {
                  where: { isCover: true },
                  take: 1,
                  select: { url: true },
                },
                unit: {
                  select: {
                    id: true,
                    unitNumber: true,
                    unitCategory: true,
                    occupancy: true,
                    occupancyState: true,
                    status: true,
                    building: {
                      select: {
                        id: true,
                        name: true,
                        reference: true,
                        operationalStatus: true,
                        isArchived: true,
                        coverImageUrl: true,
                      },
                    },
                    maintenanceTickets: {
                      where: { status: { in: ['open', 'assigned', 'in_progress'] } },
                      select: { id: true },
                      take: 1,
                    },
                  },
                },
                agreements: {
                  where: { status: { in: [...ACTIVE_AGREEMENT_STATUSES] } },
                  select: {
                    id: true,
                    status: true,
                    type: true,
                    startDate: true,
                    endDate: true,
                  },
                  orderBy: { createdAt: 'desc' },
                  take: 8,
                },
                bookings: {
                  where: { status: { in: ['pending', 'confirmed'] } },
                  orderBy: { checkIn: 'asc' },
                  take: 20,
                  select: {
                    id: true,
                    checkIn: true,
                    checkOut: true,
                    nights: true,
                    totalPrice: true,
                    status: true,
                    paymentStatus: true,
                    adults: true,
                    children: true,
                    guestId: true,
                    guestName: true,
                    guestEmail: true,
                  },
                },
              },
            },
          },
        })
      : [],
    orgIds.length
      ? prisma.user.findMany({
          where: {
            role: 'tenant',
            OR: [
              {
                tenantApplications: {
                  some: { listing: { orgListings: { some: { orgId: { in: orgIds } } } } },
                },
              },
              {
                tenantAgreements: {
                  some: { listing: { orgListings: { some: { orgId: { in: orgIds } } } } },
                },
              },
              { currentlyRentingUnits: { some: { organizationId: { in: orgIds } } } },
            ],
          },
          orderBy: { fullName: 'asc' },
          take: 250,
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            idVerified: true,
            ninVerified: true,
            emailVerified: true,
            phoneVerified: true,
            addressLine1: true,
            city: true,
          },
        })
      : [],
    prisma.documentTemplate.findMany({
      where: { active: true },
      orderBy: [{ name: 'asc' }, { version: 'desc' }],
      select: {
        id: true,
        name: true,
        version: true,
        propertyType: true,
        tenancyType: true,
        language: true,
        effectiveDate: true,
        expiryDate: true,
        countryId: true,
        mandatoryClauses: true,
        jurisdiction: { select: { id: true, name: true, level: true } },
      },
    }),
  ]);

  const uniqueListings = new Map<string, (typeof orgListings)[number]>();
  for (const orgListing of orgListings) {
    if (orgListing.listing && !uniqueListings.has(orgListing.listing.id)) {
      uniqueListings.set(orgListing.listing.id, orgListing);
    }
  }

  const options: EstateAgreementOptions = {
    listings: Array.from(uniqueListings.values()).map(({ org, listing }) => ({
      id: listing.id,
      title: listing.title,
      address: listing.address,
      area: listing.area,
      city: listing.city,
      state: listing.state,
      listingType: listing.listingType,
      propertyType: listing.propertyType,
      price: Number(listing.price),
      pricePeriod: listing.pricePeriod,
      cautionDeposit: listing.cautionDeposit === null ? null : Number(listing.cautionDeposit),
      serviceCharge: listing.serviceCharge === null ? null : Number(listing.serviceCharge),
      bedrooms: listing.bedrooms,
      bathrooms: listing.bathrooms,
      sizeSqm: listing.sizeSqm === null ? null : Number(listing.sizeSqm),
      coverImage: listing.images[0]?.url ?? listing.unit?.building?.coverImageUrl ?? null,
      organization: org,
      owner: listing.owner,
      unit: listing.unit
        ? {
            id: listing.unit.id,
            unitNumber: listing.unit.unitNumber,
            unitCategory: listing.unit.unitCategory,
            occupancy: listing.unit.occupancy,
            occupancyState: listing.unit.occupancyState,
            status: listing.unit.status,
            building: listing.unit.building,
            maintenanceBlocked: listing.unit.maintenanceTickets.length > 0,
          }
        : null,
      activeAgreements: listing.agreements.map((agreement) => ({
        id: agreement.id,
        status: agreement.status,
        type: agreement.type,
        startDate: agreement.startDate?.toISOString() ?? null,
        endDate: agreement.endDate?.toISOString() ?? null,
      })),
      bookings: listing.bookings.map((booking) => ({
        id: booking.id,
        checkIn: booking.checkIn,
        checkOut: booking.checkOut,
        nights: booking.nights,
        totalPrice: Number(booking.totalPrice),
        status: booking.status,
        paymentStatus: booking.paymentStatus,
        adults: booking.adults,
        children: booking.children,
        guestId: booking.guestId,
        guestName: booking.guestName,
        guestEmail: booking.guestEmail,
      })),
    })),
    tenants,
    templates: [{id:'builtin',name:'PropatiBox standard agreement',version:1,propertyType:null,tenancyType:null,language:'en',effectiveDate:null,expiryDate:null,countryId:'NG',jurisdiction:null,mandatoryClauseCount:0},...templates.map((template) => ({
      ...template,
      effectiveDate: template.effectiveDate?.toISOString() ?? null,
      expiryDate: template.expiryDate?.toISOString() ?? null,
      mandatoryClauseCount: Array.isArray(template.mandatoryClauses)
        ? template.mandatoryClauses.length
        : template.mandatoryClauses && typeof template.mandatoryClauses === 'object'
          ? Object.keys(template.mandatoryClauses as object).length
          : 0,
    }))],
    initialListingId: filters.listingId ?? null,
    initialAgreementTypeId: filters.agreementTypeId ?? null,
  };

  return <NewEstateAgreementClient options={options} />;
}
