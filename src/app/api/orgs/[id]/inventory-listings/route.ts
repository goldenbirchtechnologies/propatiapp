import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { getOrgPropertyAccess } from '@/lib/org-property-access';
import { publicationIssues } from '@/lib/public-listing';
import { prisma } from '@/lib/prisma';

const money = z.number().nonnegative().max(9999999999999).nullable().optional();
const dateValue = z.string().trim().max(40).nullable().optional();
const jsonObject = z.record(z.string(), z.unknown()).nullable().optional();
const listingFields = z.object({
  title: z.string().trim().min(5).max(180),
  description: z.string().trim().max(5000),
  listingType: z.enum(['rent', 'sale', 'short_let', 'share', 'commercial']),
  price: z.number().positive().max(9999999999999),
  pricePeriod: z.enum(['night', 'month', 'year', 'total']),
  cautionDeposit: money,
  serviceCharge: money,
  agencyFee: money,
  agreementFee: money,
  bedrooms: z.number().int().min(0).max(100).nullable().optional(),
  bathrooms: z.number().int().min(0).max(100).nullable().optional(),
  toilets: z.number().int().min(0).max(100).nullable().optional(),
  sizeSqm: money,
  floors: z.number().int().min(0).max(200).nullable().optional(),
  parkingSpaces: z.number().int().min(0).max(500).nullable().optional(),
  furnished: z.boolean().optional(),
  amenities: jsonObject,
  availableFrom: dateValue,
  minimumStay: z.number().int().positive().nullable().optional(),
  guestsCount: z.number().int().positive().nullable().optional(),
  bedsCount: z.number().int().positive().nullable().optional(),
  weekendPricing: money,
  highlights: z.array(z.string().trim().min(1).max(160)).max(20).nullable().optional(),
  houseRules: jsonObject,
  safetyDisclosures: jsonObject,
  kycCompliance: jsonObject,
});
const createSchema = listingFields.extend({ unitId: z.string().min(1) });
const patchSchema = listingFields.partial().extend({
  listingId: z.string().min(1),
  action: z.enum(['publish', 'unpublish', 'archive', 'edit']),
});

const eligible = (unit: { occupancy: string; status: string; occupancyState: string; building: { isArchived: boolean; operationalStatus: string } | null }) => unit.building && !unit.building.isArchived && unit.building.operationalStatus === 'operational' && unit.occupancy === 'VACANT' && unit.status === 'AVAILABLE' && ['vacant', 'available'].includes(unit.occupancyState);

async function authorise(request: NextRequest, id: string) {
  const auth = await withAuth(request, ['estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const access = await getOrgPropertyAccess(auth.user, id, 'manage');
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  return auth;
}

function parseDate(value: string | null | undefined) {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function cleanJson(value: Record<string, unknown> | null | undefined): Prisma.InputJsonValue | undefined {
  if (!value || !Object.keys(value).length) return undefined;
  return value as Prisma.InputJsonValue;
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await authorise(request, id);
  if (auth instanceof NextResponse) return auth;

  try {
    const parsed = createSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: 'Please complete the listing details.' }, { status: 400 });
    const input = parsed.data;
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM units WHERE id = ${input.unitId} FOR UPDATE`;
      const unit = await tx.unit.findFirst({
        where: { id: input.unitId, organizationId: id },
        include: {
          building: true,
          images: { orderBy: { sortOrder: 'asc' } },
          listings: { where: { status: { not: 'deleted' } }, select: { id: true } },
        },
      });
      if (!unit || !eligible(unit)) throw new Error('Choose an available, vacant unit in an operational building.');
      if (unit.listings.length || unit.isListed) throw new Error('This unit already has a listing.');
      const building = unit.building!;
      if (!building.streetAddress || !building.city || !building.state) throw new Error('Complete the building address, city and state before creating a listing.');

      // The unit gallery is an internal record. Only approved photographs
      // are copied into a new public listing.
      const approvedPhotos = unit.images.filter((image) => image.publishApproved && image.category !== 'floor_plan');
      const approvedCoverId = approvedPhotos.find((image) => image.isCover)?.id || approvedPhotos[0]?.id;
      const photos = approvedPhotos.map((image, sortOrder) => ({ url: image.url, publicId: image.publicId, isCover: image.id === approvedCoverId, sortOrder }));

      const listing = await tx.listing.create({
        data: {
          ownerId: auth.user.id,
          unitId: unit.id,
          title: input.title,
          description: input.description,
          listingType: input.listingType,
          price: input.price,
          pricePeriod: input.pricePeriod,
          propertyType: unit.type,
          address: building.streetAddress,
          area: building.landmark || building.city,
          city: building.city,
          state: building.state,
          postalCode: building.postalCode,
          floors: input.floors ?? building.floors,
          parkingSpaces: input.parkingSpaces ?? building.parkingCapacity,
          coordinates: building.coordinates ?? undefined,
          bedrooms: input.bedrooms ?? unit.bedrooms,
          bathrooms: input.bathrooms ?? unit.bathrooms,
          toilets: input.toilets ?? undefined,
          sizeSqm: input.sizeSqm ?? unit.sizeSqm,
          cautionDeposit: input.cautionDeposit ?? unit.cautionDeposit,
          serviceCharge: input.serviceCharge ?? unit.serviceCharge,
          agencyFee: input.agencyFee ?? undefined,
          agreementFee: input.agreementFee ?? undefined,
          furnished: input.furnished ?? false,
          amenities: cleanJson(input.amenities),
          availableFrom: parseDate(input.availableFrom),
          minimumStay: input.minimumStay ?? unit.minimumStay,
          guestsCount: input.guestsCount ?? undefined,
          bedsCount: input.bedsCount ?? undefined,
          weekendPricing: input.weekendPricing ?? undefined,
          highlights: input.highlights ?? undefined,
          houseRules: cleanJson(input.houseRules),
          safetyDisclosures: cleanJson(input.safetyDisclosures),
          kycCompliance: cleanJson(input.kycCompliance),
          images: { create: photos },
          status: 'draft',
          orgListings: { create: { orgId: id } },
        },
      });
      if (unit.buildingId) await tx.buildingActivity.create({ data: { buildingId: unit.buildingId, actorId: auth.user.id, action: 'unit.listing.created', summary: `A draft listing was created for Unit ${unit.unitNumber}.`, metadata: { unitId: unit.id, listingId: listing.id } } });
      return listing.id;
    });
    return NextResponse.json({ success: true, id: result }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (/Choose an available|already has a listing|Complete the building/.test(message)) return NextResponse.json({ error: message }, { status: 400 });
    console.error('Create inventory listing:', error);
    return NextResponse.json({ error: 'Could not create listing.' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await authorise(request, id);
  if (auth instanceof NextResponse) return auth;

  try {
    const parsed = patchSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: 'Invalid listing changes.' }, { status: 400 });
    const input = parsed.data;
    await prisma.$transaction(async (tx) => {
      const record = await tx.listing.findFirst({
        where: { id: input.listingId, orgListings: { some: { orgId: id } } },
        include: { unit: { include: { building: true } }, owner: { select: { fullName: true, email: true, phone: true } }, verification: { select: { overallStatus: true } }, images: { select: { id: true }, take: 1 } },
      });
      if (!record || (record.unit && record.unit.organizationId !== id)) throw new Error('Listing not found in this organisation.');
      if (!record.unit && auth.user.role !== 'admin' && record.ownerId !== auth.user.id) throw new Error('Only the listing owner can change this legacy record.');
      if (record.unit) await tx.$queryRaw`SELECT id FROM units WHERE id = ${record.unit.id} FOR UPDATE`;

      if (input.action === 'publish') {
        if (!record.unit) throw new Error('Choose a registered unit before publishing.');
        if (record.verification && ['rejected', 'frozen'].includes(record.verification.overallStatus)) throw new Error('This listing cannot be published until verification is resolved.');
        const unit = await tx.unit.findUnique({ where: { id: record.unit.id }, include: { building: true } });
        if (!unit || !eligible(unit)) throw new Error('This unit is no longer available for publication.');
        const other = await tx.listing.count({ where: { unitId: unit.id, status: 'active', id: { not: record.id } } });
        if (other) throw new Error('This unit already has a published listing.');
        const subscription = await tx.userSubscription.findFirst({ where: { userId: record.ownerId, status: 'active' }, include: { plan: { select: { maxListings: true, name: true } } }, orderBy: { createdAt: 'desc' } });
        if (subscription?.plan && subscription.plan.maxListings > 0) {
          const count = await tx.listing.count({ where: { ownerId: record.ownerId, status: 'active', id: { not: record.id } } });
          if (count >= subscription.plan.maxListings) throw new Error(`Active listing limit reached for the ${subscription.plan.name} plan.`);
        }
        const issues = publicationIssues(record);
        if (!record.images.length) issues.push('Add at least one listing photograph.');
        if (issues.length) throw new Error(issues.join(' '));
        await tx.listing.update({ where: { id: record.id }, data: { status: 'active', publishedAt: new Date() } });
        await tx.unit.update({ where: { id: unit.id }, data: { isListed: true } });
      } else if (input.action === 'edit') {
        const data = {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.price !== undefined ? { price: input.price } : {}),
          ...(input.listingType !== undefined ? { listingType: input.listingType } : {}),
          ...(input.pricePeriod !== undefined ? { pricePeriod: input.pricePeriod } : {}),
          ...(input.cautionDeposit != null ? { cautionDeposit: input.cautionDeposit } : {}),
          ...(input.serviceCharge != null ? { serviceCharge: input.serviceCharge } : {}),
          ...(input.agencyFee != null ? { agencyFee: input.agencyFee } : {}),
          ...(input.agreementFee != null ? { agreementFee: input.agreementFee } : {}),
          ...(input.bedrooms != null ? { bedrooms: input.bedrooms } : {}),
          ...(input.bathrooms != null ? { bathrooms: input.bathrooms } : {}),
          ...(input.toilets != null ? { toilets: input.toilets } : {}),
          ...(input.sizeSqm != null ? { sizeSqm: input.sizeSqm } : {}),
          ...(input.floors != null ? { floors: input.floors } : {}),
          ...(input.parkingSpaces != null ? { parkingSpaces: input.parkingSpaces } : {}),
          ...(input.furnished !== undefined ? { furnished: input.furnished } : {}),
          ...(input.amenities !== undefined ? { amenities: cleanJson(input.amenities) } : {}),
          ...(input.availableFrom !== undefined ? { availableFrom: parseDate(input.availableFrom) } : {}),
          ...(input.minimumStay != null ? { minimumStay: input.minimumStay } : {}),
          ...(input.guestsCount != null ? { guestsCount: input.guestsCount } : {}),
          ...(input.bedsCount != null ? { bedsCount: input.bedsCount } : {}),
          ...(input.weekendPricing != null ? { weekendPricing: input.weekendPricing } : {}),
          ...(input.highlights != null ? { highlights: input.highlights } : {}),
          ...(input.houseRules !== undefined ? { houseRules: cleanJson(input.houseRules) } : {}),
          ...(input.safetyDisclosures !== undefined ? { safetyDisclosures: cleanJson(input.safetyDisclosures) } : {}),
          ...(input.kycCompliance !== undefined ? { kycCompliance: cleanJson(input.kycCompliance) } : {}),
        };
        if (record.status === 'active') {
          const issues = publicationIssues({ ...record, ...data });
          if (issues.length) throw new Error(issues.join(' '));
        }
        await tx.listing.update({ where: { id: record.id }, data });
      } else {
        await tx.listing.update({ where: { id: record.id }, data: { status: input.action === 'archive' ? 'deleted' : 'suspended' } });
        if (record.unit) {
          const other = await tx.listing.count({ where: { unitId: record.unit.id, status: 'active', id: { not: record.id } } });
          await tx.unit.update({ where: { id: record.unit.id }, data: { isListed: other > 0 } });
        }
      }
      if (record.unit?.buildingId) await tx.buildingActivity.create({ data: { buildingId: record.unit.buildingId, actorId: auth.user.id, action: `unit.listing.${input.action}`, summary: `Listing ${record.title} was ${input.action === 'publish' ? 'published' : input.action === 'edit' ? 'updated' : input.action === 'unpublish' ? 'unpublished' : 'archived'}.`, metadata: { unitId: record.unit.id, listingId: record.id } } });
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    console.error('Update inventory listing:', error);
    const known = /Listing not found|Only the listing owner|Choose a registered unit|no longer available|already has a published|verification is resolved|listing limit reached|Add a descriptive|Add a real property|Choose a transaction|Choose a property|Complete the property|Enter a valid price|Set a nightly|Enter guest|Set the rent|Add a representative/i.test(message);
    return NextResponse.json({ error: known ? message : 'Could not update listing.' }, { status: known ? 400 : 500 });
  }
}
