import { quotaError } from '@/lib/plans';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { estateListingIds, loadAgentEstate, unitById } from '@/lib/agent-workspace';
import { prisma } from '@/lib/prisma';
import { publicationIssues } from '@/lib/public-listing';

const bodySchema = z.object({
  action: z.enum(['create', 'publish', 'pause']),
  title: z.string().trim().min(5).max(160).optional(),
  description: z.string().trim().max(5000).optional().nullable(),
});

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string; unitId: string }> }) {
  const auth = await withAuth(request, ['agent']);
  if (auth instanceof NextResponse) return auth;
  const { id, unitId } = await params;

  const estate = await loadAgentEstate(auth.user.id, id);
  if (!estate) return NextResponse.json({ error: 'This property is not assigned to you' }, { status: 403 });

  const unit = unitById(estate, unitId);
  if (!unit) return NextResponse.json({ error: 'Unit not found on this estate' }, { status: 404 });
  if (!unit.managed) return NextResponse.json({ error: 'This unit is outside your mandate scope' }, { status: 403 });

  let input: z.infer<typeof bodySchema>;
  try {
    input = bodySchema.parse(await request.json());
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Invalid listing action', details: error.flatten() }, { status: 400 });
    throw error;
  }

  if (input.action === 'create' && !estate.permissions.can('add_listings')) {
    return NextResponse.json({ error: 'Your mandate does not include creating listings' }, { status: 403 });
  }
  if (input.action === 'publish' && !estate.permissions.can('publish_listings')) {
    return NextResponse.json({ error: 'Publishing is not delegated for this mandate; request owner approval instead' }, { status: 403 });
  }
  if (input.action === 'pause' && !estate.permissions.can('publish_listings') && !estate.permissions.can('edit_listings')) {
    return NextResponse.json({ error: 'You cannot change the listing state for this assignment' }, { status: 403 });
  }

  const allowedListingIds = estateListingIds(estate);

  try {
    if (input.action === 'create') {
      if (unit.occupancy === 'OCCUPIED') {
        return NextResponse.json({ error: 'Only vacant units can be listed on the marketplace' }, { status: 409 });
      }
      const existing = await prisma.listing.findFirst({
        where: {
          status: { in: ['draft', 'active'] },
          ...(unit.kind === 'space' ? { spaceId: unit.id } : { unitId: unit.id }),
        },
        select: { id: true },
      });
      if (existing) {
        return NextResponse.json({ error: 'This unit already has a draft or active listing', listingId: existing.id }, { status: 409 });
      }
      if (!estate.owner?.id) return NextResponse.json({ error: 'The estate has no owner on record' }, { status: 409 });

      const listing = await prisma.listing.create({
        data: {
          ownerId: estate.owner.id,
          agentId: auth.user.id,
          title: input.title || `${estate.name} · ${unit.ref}`,
          description: input.description || estate.description,
          listingType: (estate.listingType as never) || 'rent',
          address: estate.address,
          area: estate.area,
          state: estate.state,
          city: estate.city,
          price: unit.rent,
          pricePeriod: unit.pricePeriod,
          status: 'draft',
          propertyId: estate.propertyId,
          spaceId: unit.kind === 'space' ? unit.id : null,
          unitId: unit.kind === 'unit' ? unit.id : null,
        },
        select: { id: true, title: true, status: true },
      });

      if (unit.kind === 'unit') {
        await prisma.unit.update({ where: { id: unit.id }, data: { listingId: listing.id, isListed: false } });
      }
      return NextResponse.json({ success: true, listing }, { status: 201 });
    }

    const target = await prisma.listing.findFirst({
      where: {
        id: { in: allowedListingIds.length ? allowedListingIds : ['__none__'] },
        ...(unit.kind === 'space' ? { spaceId: unit.id } : { unitId: unit.id }),
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true, status: true },
    });
    const listingId = unit.listingId && allowedListingIds.includes(unit.listingId) ? unit.listingId : target?.id ?? null;
    if (!listingId) return NextResponse.json({ error: 'No listing exists for this unit' }, { status: 404 });
    if (input.action === 'publish') {
      const candidate = await prisma.listing.findUnique({ where: { id: listingId }, include: { owner: { select: { fullName: true, email: true, phone: true } }, agent: { select: { fullName: true, email: true, phone: true } } } });
      const issues = candidate ? publicationIssues(candidate) : ['Listing is unavailable.'];
      if (issues.length) return NextResponse.json({ error: 'Complete the listing before publication', issues }, { status: 422 });
    }

    const status = input.action === 'publish' ? 'active' : 'suspended';
    const listing = await prisma.listing.update({ where: { id: listingId }, data: { status }, select: { id: true, status: true } });

    if (unit.kind === 'unit') {
      await prisma.unit.update({ where: { id: unit.id }, data: { isListed: status === 'active' } });
    }

    return NextResponse.json({ success: true, listing });
  } catch (error) {
    const limitResponse = quotaError(error);
    if (limitResponse) return limitResponse;
    console.error('Agent unit listing action error:', error);
    return NextResponse.json({ error: 'Could not update the listing' }, { status: 500 });
  }
}
