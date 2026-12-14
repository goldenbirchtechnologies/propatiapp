import { prisma } from '@/lib/prisma';
import { paymentsFor, photoQuery } from './data';

export async function getUnit(ownerId: string, propertyId: string, id: string) {
  const space = await prisma.space.findFirst({
    where: { id, propertyId, property: { ownerId } },
    select: {
      id: true,
      name: true,
      identifier: true,
      operationalStatus: true,
      capacity: true,
      attributes: true,
      amenities: true,
      createdAt: true,
      leaseStartDate: true,
      leaseEndDate: true,
      property: {
        select: { id: true, name: true, category: true, address: true, city: true, state: true },
      },
      category: { select: { spaceType: true } },
      photos: photoQuery,
      currentTenant: { select: { id: true, fullName: true, email: true, phone: true } },
      listings: {
        where: { status: 'active' },
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: {
          id: true,
          title: true,
          listingType: true,
          price: true,
          pricePeriod: true,
          cautionDeposit: true,
          serviceCharge: true,
          bedrooms: true,
          bathrooms: true,
          sizeSqm: true,
          createdAt: true,
        },
      },
    },
  });
  if (!space) return null;
  const [payments, tickets, documents, agreements] = await Promise.all([
    paymentsFor(ownerId, { spaceId: id }),
    prisma.maintenanceTicket.findMany({
      where: { OR: [{ spaceId: id }, { listing: { spaceId: id } }] },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        title: true,
        description: true,
        priority: true,
        status: true,
        createdAt: true,
      },
    }),
    prisma.document.findMany({
      where: { listing: { spaceId: id } },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        type: true,
        createdAt: true,
        url: true,
        uploadedById: true,
        uploadedBy: { select: { fullName: true } },
      },
    }),
    prisma.agreement.findMany({
      where: { listing: { spaceId: id }, landlordId: ownerId },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        status: true,
        startDate: true,
        endDate: true,
        rentAmount: true,
        rentPeriod: true,
        pdfUrl: true,
        tenant: { select: { id: true, fullName: true } },
      },
    }),
  ]);
  const { listings, createdAt, leaseStartDate, leaseEndDate, attributes, amenities, ...unit } = space;
  const active = listings[0];
  const fields =
    attributes && typeof attributes === 'object' && !Array.isArray(attributes) ? attributes : {};
  function numeric(value: unknown) {
    return value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
  }
  return {
    ...unit,
    createdAt: createdAt.toISOString(),
    leaseStartDate: leaseStartDate?.toISOString(),
    leaseEndDate: leaseEndDate?.toISOString(),
    size: numeric(fields.sizeSqm ?? active?.sizeSqm),
    bedrooms: numeric(fields.bedrooms ?? active?.bedrooms),
    bathrooms: numeric(fields.bathrooms ?? active?.bathrooms),
    amenities: Array.isArray(amenities)
      ? amenities.filter((a): a is string => typeof a === 'string')
      : [],
    active: active
      ? {
          id: active.id,
          title: active.title,
          type: active.listingType,
          period: active.pricePeriod,
          createdAt: active.createdAt.toISOString(),
          price: Number(active.price),
          deposit: numeric(active.cautionDeposit),
          service: numeric(active.serviceCharge),
        }
      : null,
    payments,
    tickets: tickets.map((t) => ({ ...t, createdAt: t.createdAt.toISOString() })),
    documents: documents.map(({ url, uploadedById, createdAt, ...d }) => ({
      ...d,
      createdAt: createdAt.toISOString(),
      href: uploadedById === ownerId && url.startsWith('https://') ? url : null,
    })),
    agreements: agreements.map((a) => ({
      ...a,
      startDate: a.startDate?.toISOString(),
      endDate: a.endDate?.toISOString(),
      rentAmount: numeric(a.rentAmount),
    })),
  };
}
export type UnitView = NonNullable<Awaited<ReturnType<typeof getUnit>>>;
