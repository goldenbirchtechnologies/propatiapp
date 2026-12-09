import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { getOrgPropertyAccess } from '@/lib/org-property-access';
import { publicationIssues } from '@/lib/public-listing';
import { prisma } from '@/lib/prisma';

const createSchema = z.object({ unitId: z.string().min(1), title: z.string().trim().min(5).max(180), description: z.string().trim().max(5000), listingType: z.enum(['rent', 'sale', 'short_let', 'share', 'commercial']), price: z.number().positive().max(9999999999999), pricePeriod: z.enum(['night', 'month', 'year', 'total']) });
const patchSchema = z.object({ listingId: z.string().min(1), action: z.enum(['publish', 'unpublish', 'archive', 'edit']), title: z.string().trim().min(5).max(180).optional(), description: z.string().trim().max(5000).optional(), listingType: z.enum(['rent', 'sale', 'short_let', 'share', 'commercial']).optional(), pricePeriod: z.enum(['night', 'month', 'year', 'total']).optional(), price: z.number().positive().max(9999999999999).optional() });
const eligible = (unit: { occupancy: string; status: string; occupancyState: string; building: { isArchived: boolean; operationalStatus: string } | null }) => unit.building && !unit.building.isArchived && unit.building.operationalStatus === 'operational' && unit.occupancy === 'VACANT' && unit.status === 'AVAILABLE' && ['vacant', 'available'].includes(unit.occupancyState);

async function authorise(request: NextRequest, id: string) {
  const auth = await withAuth(request, ['estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const access = await getOrgPropertyAccess(auth.user, id, 'manage');
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  return auth;
}
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await authorise(request, id); if (auth instanceof NextResponse) return auth;
  try {
    const parsed = createSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: 'Please complete the listing details.' }, { status: 400 });
    const input = parsed.data;
    // Inventory already consumes the organisation's unit allowance. A listing
    // for that unit must not also consume the separate landlord property cap.
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM units WHERE id = ${input.unitId} FOR UPDATE`;
      const unit = await tx.unit.findFirst({ where: { id: input.unitId, organizationId: id }, include: { building: true, images: { orderBy: { sortOrder: 'asc' } }, listings: { where: { status: { not: 'deleted' } }, select: { id: true } } } });
      if (!unit || !eligible(unit)) throw new Error('Choose an available, vacant unit in an operational building.');
      if (unit.listings.length || unit.isListed) throw new Error('This unit already has a listing.');
      const b = unit.building!;
      if (!b.streetAddress || !b.city || !b.state) throw new Error('Complete the building address, city and state before creating a listing.');
      const photos = unit.images.length ? unit.images.map((image) => ({ url: image.url, publicId: image.publicId, isCover: image.isCover, sortOrder: image.sortOrder })) : b.coverImageUrl ? [{ url: b.coverImageUrl, isCover: true, sortOrder: 0 }] : [];
      const listing = await tx.listing.create({ data: { ownerId: auth.user.id, unitId: unit.id, title: input.title, description: input.description, listingType: input.listingType, price: input.price, pricePeriod: input.pricePeriod, propertyType: unit.type, address: b.streetAddress, area: b.landmark || b.city, city: b.city, state: b.state, bedrooms: unit.bedrooms, bathrooms: unit.bathrooms, sizeSqm: unit.sizeSqm, images: { create: photos }, status: 'draft', orgListings: { create: { orgId: id } } } });
      return listing.id;
    });
    return NextResponse.json({ success: true, id: result }, { status: 201 });
  } catch (error) { const message = error instanceof Error ? error.message : ''; if (/Choose an available|already has a listing|Complete the building/.test(message)) return NextResponse.json({ error: message }, { status: 400 }); console.error('Create inventory listing:', error); return NextResponse.json({ error: 'Could not create listing.' }, { status: 500 }); }
}
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await authorise(request, id); if (auth instanceof NextResponse) return auth;
  try {
    const parsed = patchSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: 'Invalid listing changes.' }, { status: 400 });
    const input = parsed.data;
    await prisma.$transaction(async (tx) => {
      const record = await tx.listing.findFirst({ where: { id: input.listingId, orgListings: { some: { orgId: id } } }, include: { unit: { include: { building: true } }, owner: { select: { fullName: true, email: true, phone: true } }, verification: { select: { overallStatus: true } } } });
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
        if (issues.length) throw new Error(issues.join(' '));
        await tx.listing.update({ where: { id: record.id }, data: { status: 'active', publishedAt: new Date() } });
        await tx.unit.update({ where: { id: unit.id }, data: { isListed: true } });
      } else if (input.action === 'edit') {
        const data = { title: input.title, description: input.description, price: input.price, listingType: input.listingType, pricePeriod: input.pricePeriod };
        if (record.status === 'active') { const issues = publicationIssues({ ...record, ...data }); if (issues.length) throw new Error(issues.join(' ')); }
        await tx.listing.update({ where: { id: record.id }, data });
      } else {
        await tx.listing.update({ where: { id: record.id }, data: { status: input.action === 'archive' ? 'deleted' : 'suspended' } });
        if (record.unit) {
          const other = await tx.listing.count({ where: { unitId: record.unit.id, status: 'active', id: { not: record.id } } });
          await tx.unit.update({ where: { id: record.unit.id }, data: { isListed: other > 0 } });
        }
      }
    });
    return NextResponse.json({ success: true });
  } catch (error) { const message = error instanceof Error ? error.message : ''; console.error('Update inventory listing:', error); const known = /Listing not found|Only the listing owner|Choose a registered unit|no longer available|already has a published|verification is resolved|listing limit reached|Add a descriptive|Add a real property|Choose a transaction|Choose a property|Complete the property|Enter a valid price|Set a nightly|Enter guest|Set the rent|Add a representative/i.test(message); return NextResponse.json({ error: known ? message : 'Could not update listing.' }, { status: known ? 400 : 500 }); }
}
