import { quotaError } from '@/lib/plans';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { getOrgPropertyAccess } from '@/lib/org-property-access';
import { publicationIssues } from '@/lib/public-listing';
import { prisma } from '@/lib/prisma';

const bodySchema = z.object({ unitId: z.string().trim().min(1).max(100) });
type Context = { params: Promise<{ id: string; listingId: string }> };

async function authorize(request: NextRequest, orgId: string) {
  const auth = await withAuth(request, ['estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const access = await getOrgPropertyAccess(auth.user, orgId, 'manage');
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  return auth;
}

export async function GET(request: NextRequest, { params }: Context) {
  const { id, listingId } = await params;
  const auth = await authorize(request, id);
  if (auth instanceof NextResponse) return auth;
  const listing = await prisma.listing.findFirst({
    where: { id: listingId, orgListings: { some: { orgId: id } } },
    select: { ownerId: true, unitId: true, status: true, _count: { select: { estateBuildings: true, orgListings: true, units: true } } },
  });
  if (!listing) return NextResponse.json({ error: 'Listing not found in this organisation.' }, { status: 404 });
  if (auth.user.role !== 'admin' && listing.ownerId !== auth.user.id) return NextResponse.json({ error: 'Only the listing owner can link this legacy listing.' }, { status: 403 });
  if (listing.unitId || listing.status === 'deleted') return NextResponse.json({ error: 'This listing is already linked or archived.' }, { status: 409 });
  if (listing._count.estateBuildings || listing._count.orgListings > 1 || listing._count.units > 1) return NextResponse.json({ error: 'This listing is an estate or shared property record. Create a separate unit listing to preserve its existing relationships.' }, { status: 409 });
  const query = request.nextUrl.searchParams;
  const page = Math.max(1, Number.parseInt(query.get('page') || '1', 10) || 1);
  const limit = 30;
  const search = query.get('q')?.trim().slice(0, 100) || '';
  const where = {
    organizationId: id,
    status: 'AVAILABLE' as const,
    occupancy: 'VACANT' as const,
    occupancyState: { in: ['vacant', 'available'] },
    building: { is: { isArchived: false, operationalStatus: 'operational' } },
    listings: { none: { status: { not: 'deleted' as const }, id: { not: listingId } } },
    AND: [
      { OR: [{ isListed: false }, { listingId }] },
      ...(listing._count.units === 1 ? [{ listingId }] : []),
      ...(search ? [{ OR: [{ unitNumber: { contains: search, mode: 'insensitive' as const } }, { building: { name: { contains: search, mode: 'insensitive' as const } } }] }] : []),
    ],
  };
  try {
    const [units, total] = await Promise.all([
      prisma.unit.findMany({ where, orderBy: [{ buildingName: 'asc' }, { unitNumber: 'asc' }], skip: (page - 1) * limit, take: limit, select: { id: true, unitNumber: true, floor: true, building: { select: { id: true, name: true, reference: true } } } }),
      prisma.unit.count({ where }),
    ]);
    return NextResponse.json({ data: units, pagination: { page, total, totalPages: Math.max(1, Math.ceil(total / limit)) } });
  } catch (error) {
    console.error('Legacy listing unit choices:', error);
    return NextResponse.json({ error: 'Could not load available units.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest, { params }: Context) {
  const { id, listingId } = await params;
  const auth = await authorize(request, id);
  if (auth instanceof NextResponse) return auth;
  try {
    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: 'Choose a unit to link.' }, { status: 400 });
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`estate:${id}`}))::text`;
      await tx.$queryRaw`SELECT id FROM units WHERE id = ${parsed.data.unitId} FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM listings WHERE id = ${listingId} FOR UPDATE`;
      const listing = await tx.listing.findFirst({
        where: { id: listingId, orgListings: { some: { orgId: id } } },
        include: { owner: { select: { fullName: true, email: true, phone: true } }, verification: { select: { overallStatus: true } }, orgListings: { select: { orgId: true } }, estateBuildings: { select: { id: true }, take: 1 }, units: { select: { id: true }, take: 2 } },
      });
      if (!listing) throw new Error('Listing not found in this organisation.');
      if (auth.user.role !== 'admin' && listing.ownerId !== auth.user.id) throw new Error('Only the listing owner can link this legacy listing.');
      if (listing.unitId || listing.status === 'deleted') throw new Error('This listing is already linked or archived.');
      if (listing.estateBuildings.length || listing.orgListings.length > 1 || listing.units.length > 1 || (listing.units.length === 1 && listing.units[0].id !== parsed.data.unitId)) throw new Error('This listing is an estate or shared property record. Create a separate unit listing to preserve its existing relationships.');
      const unit = await tx.unit.findFirst({ where: { id: parsed.data.unitId, organizationId: id }, include: { building: true, listings: { where: { status: { not: 'deleted' }, id: { not: listingId } }, select: { id: true }, take: 1 } } });
      if (!unit || !unit.building || unit.building.isArchived || unit.building.operationalStatus !== 'operational' || unit.status !== 'AVAILABLE' || unit.occupancy !== 'VACANT' || !['vacant', 'available'].includes(unit.occupancyState) || unit.listings.length || (unit.isListed && unit.listingId !== listingId)) throw new Error('This unit is no longer available or already has a listing.');
      if (listing.status === 'active') {
        if (listing.verification && ['rejected', 'frozen'].includes(listing.verification.overallStatus)) throw new Error('Resolve verification before linking an active listing.');
        const issues = publicationIssues(listing);
        if (issues.length) throw new Error(`Complete the active listing before linking. ${issues.join(' ')}`);
      }
      const updated = await tx.listing.updateMany({ where: { id: listingId, unitId: null }, data: { unitId: unit.id } });
      if (updated.count !== 1) throw new Error('This listing was linked by another request.');
      await tx.unit.update({ where: { id: unit.id }, data: { isListed: listing.status === 'active' } });
      await tx.buildingActivity.create({ data: { buildingId: unit.building.id, actorId: auth.user.id, action: 'listing.linked', summary: `Legacy listing ${listing.title} was linked to unit ${unit.unitNumber}.`, metadata: { listingId, unitId: unit.id } } });
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    const limitResponse = quotaError(error);
    if (limitResponse) return limitResponse;
    const message = error instanceof Error ? error.message : '';
    const known = /Listing not found|Only the listing owner|already linked or archived|estate or shared property|no longer available|already has a listing|Resolve verification|Complete the active listing|linked by another request/.test(message);
    if (!known) console.error('Link legacy listing:', error);
    const status = !known ? 500 : message.startsWith('Listing not found') ? 404 : message.startsWith('Only the listing owner') ? 403 : 409;
    return NextResponse.json({ error: known ? message : 'Could not link the listing.' }, { status });
  }
}
