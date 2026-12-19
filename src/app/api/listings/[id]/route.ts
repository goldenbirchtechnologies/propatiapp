import { quotaError } from '@/lib/plans';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { updateListingSchema } from '@/lib/validators';
import { requireAgentPermission } from '@/lib/api-auth';
import { publicationIssues, publicListingWhere } from '@/lib/public-listing';
import { listingWorkspaceLinks } from '@/lib/portal-context';

// Units are private inventory. Only link to separately published rental listings.
async function relatedRentals(listing: {
  id: string;
  propertyId?: string | null;
  unit?: { listingId: string | null } | null;
}) {
  const contact = { select: { fullName: true, phone: true, email: true } };
  const matches = await prisma.listing.findMany({
    where: {
      ...publicListingWhere,
      listingType: 'rent',
      id: { not: listing.id },
      OR: [
        ...(listing.propertyId ? [{ propertyId: listing.propertyId }] : []),
        { unit: { listingId: listing.unit?.listingId || listing.id } },
      ],
    },
    orderBy: { price: 'asc' },
    select: {
      id: true, title: true, description: true, listingType: true, propertyType: true,
      address: true, area: true, state: true, price: true, pricePeriod: true,
      bedrooms: true, bathrooms: true, sizeSqm: true, availableFrom: true,
      agent: contact, owner: contact,
      marketingListings: {
        where: { status: 'published', approvalStatus: 'approved' },
        orderBy: { updatedAt: 'desc' }, take: 1,
        select: { title: true, description: true, price: true, pricePeriod: true },
      },
    },
  });
  return matches.flatMap(item => {
    const marketing = item.marketingListings[0];
    const title = marketing?.title || item.title;
    const description = marketing?.description || item.description;
    const price = marketing?.price || item.price;
    const pricePeriod = marketing?.pricePeriod || item.pricePeriod;
    if (publicationIssues({ ...item, title, description, price, pricePeriod }).length) return [];
    const { id, bedrooms, bathrooms, sizeSqm, availableFrom } = item;
    return [{ id, title, price, pricePeriod, bedrooms, bathrooms, sizeSqm, availableFrom }];
  });
}

// GET /api/listings/[id] - Public access to view single listing
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Listing ID is required' },
        { status: 400 }
      );
    }

    // Fetch listing with all relations
    const listing = await prisma.listing.findUnique({
      where: { id },
      include: {
        unit: { select: { listingId: true } },
        _count: { select: { units: true } },
        units: {
          where: { isListed: true },
          orderBy: [{ floor: 'asc' }, { unitNumber: 'asc' }],
          select: {
            id: true,
            unitNumber: true,
            type: true,
            unitCategory: true,
            bedrooms: true,
            bathrooms: true,
            rent: true,
            pricePeriod: true,
            images: {
              orderBy: [{ isCover: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
              select: { id: true, url: true, isCover: true, sortOrder: true, caption: true, category: true },
            },
          },
        },
        owner: {
          select: {
            id: true,
            fullName: true,
            phone: true,
            phoneVerified: true,
            email: true,
            role: true,
            avatarUrl: true,
          },
        },
        agent: {
          select: {
            id: true,
            fullName: true,
            phone: true,
            email: true,
            avatarUrl: true,
          },
        },
        images: {
          orderBy: { sortOrder: 'asc' },
        },
        documents: { where: { accessControl: 'public' }, select: { id: true, name: true, type: true, url: true } },
        verification: true,
        marketingListings: {
          where: { status: 'published', approvalStatus: 'approved' },
          orderBy: { updatedAt: 'desc' },
          take: 1,
          select: { id: true, title: true, description: true, price: true, pricePeriod: true, media: true, slug: true, agent: { select: { id: true, fullName: true, phone: true, email: true, avatarUrl: true } } },
        },
      },
    });

    if (!listing) {
      return NextResponse.json(
        { success: false, error: 'Listing not found' },
        { status: 404 }
      );
    }

    // Only show active listings to public (unless authenticated owner/admin)
    const user = await getCurrentUser();
    const isOwner = user?.id === listing.ownerId;
    const isAdmin = user?.role === 'admin';

    if (listing.status !== 'active' && !isOwner && !isAdmin) {
      return NextResponse.json(
        { success: false, error: 'Listing not available' },
        { status: 403 }
      );
    }
    if (!isOwner && !isAdmin && publicationIssues({ ...listing, title: listing.marketingListings[0]?.title || listing.title, description: listing.marketingListings[0]?.description || listing.description }).length) return NextResponse.json({ success: false, error: 'Listing is being updated' }, { status: 404 });

    const { unit, _count, ...publicListing } = listing;
    const [saved, workspaceLinks, rentalUnits] = await Promise.all([
      user ? prisma.savedListing.findUnique({
        where: { userId_listingId: { userId: user.id, listingId: id } }, select: { id: true },
      }) : null,
      listingWorkspaceLinks(user, listing),
      listing.listingType === 'rent' && (listing.propertyId || unit?.listingId || _count?.units)
        ? relatedRentals(listing) : undefined,
    ]);

    // Increment view count (async, don't wait)
    prisma.listing
      .update({
        where: { id },
        data: { viewsCount: { increment: 1 } },
      })
      .catch(() => {}); // Ignore errors

    // Format response
    const coverImage =
      listing.images.find((img) => img.isCover)?.url || listing.images[0]?.url;

    const marketing = listing.marketingListings[0];
    const response = {
      success: true,
      data: {
        ...publicListing,
        rentalUnits,
        title: marketing?.title || listing.title,
        description: marketing?.description || listing.description,
        price: marketing?.price || listing.price,
        pricePeriod: marketing?.pricePeriod || listing.pricePeriod,
        images: marketing && Array.isArray(marketing.media) && marketing.media.length > 0 ? marketing.media.filter((url): url is string => typeof url === 'string').map((url) => ({ url })) : listing.images,
        agent: marketing?.agent || listing.agent,
        marketingListing: marketing || null,
        priceFormatted: `₦${Number(marketing?.price || listing.price).toLocaleString()}`,
        coverImage,
        savedByCurrentUser: !!saved,
        workspaceLinks,
        verification: listing.verification
          ? {
              overallStatus: listing.verification.overallStatus,
              currentLayer: listing.verification.currentLayer,
              l1Status: listing.verification.l1Status,
              l2Status: listing.verification.l2Status,
              l3Status: listing.verification.l3Status,
              l4Status: listing.verification.l4Status,
              l5Status: listing.verification.l5Status,
              reviewedAt: listing.verification.reviewedAt,
            }
          : null,
      },
    };

    return NextResponse.json(response, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('GET /api/listings/[id] error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// PATCH /api/listings/[id] - Update listing (owner or authorized agent)
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Listing ID is required' },
        { status: 400 }
      );
    }

    // Get authenticated user
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Unauthenticated' },
        { status: 401 }
      );
    }

    // Check if listing exists and get owner
    const listing = await prisma.listing.findUnique({
      where: { id },
      include: {
        owner: { select: { fullName: true, email: true, phone: true } },
        agent: { select: { fullName: true, email: true, phone: true } },
      },
    });

    if (!listing) {
      return NextResponse.json(
        { success: false, error: 'Listing not found' },
        { status: 404 }
      );
    }

    // Verify ownership (or admin)
    const isOwner = user.id === listing.ownerId;
    const isAdmin = user.role === 'admin';

    let agentAllowed = false;
    if (!isOwner && !isAdmin && user.role === 'agent') {
      const permissionResult = await requireAgentPermission(user, id, 'edit_listings');
      if (permissionResult instanceof NextResponse) {
        return permissionResult;
      }
      agentAllowed = true;
    }

    if (!isOwner && !isAdmin && !agentAllowed) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: You can only update your own listings' },
        { status: 403 }
      );
    }

    // Parse and validate request body
    const body = await request.json();
    const validated = updateListingSchema.parse(body);

    // Restrict admin-only fields
    if (!isAdmin) {
      delete (validated as Record<string, unknown>).verificationTier;
      delete (validated as Record<string, unknown>).isFeatured;
    }
    if (validated.status === 'active' && user.role === 'estate_manager' && !listing.unitId) {
      return NextResponse.json({ error: 'Choose an available unit before publishing.' }, { status: 400 });
    }
    if (validated.status === 'active' && listing.unitId) {
      const unit = await prisma.unit.findUnique({ where: { id: listing.unitId }, include: { building: { select: { isArchived: true, operationalStatus: true } } } });
      if (user.role === 'estate_manager' && !unit?.building) return NextResponse.json({ error: 'The listing must reference a registered building unit.' }, { status: 409 });
      if (unit?.building && (unit.building.isArchived || unit.building.operationalStatus !== 'operational' || unit.status !== 'AVAILABLE' || unit.occupancy !== 'VACANT' || !['vacant', 'available'].includes(unit.occupancyState))) return NextResponse.json({ error: 'The linked unit is not available for publication.' }, { status: 409 });
    }
    if (validated.status === 'active' || (listing.status === 'active' && validated.status !== 'draft' && validated.status !== 'suspended')) {
      const issues = publicationIssues({ ...listing, ...validated });
      if (issues.length) return NextResponse.json({ error: 'Complete the listing before publication', issues }, { status: 422 });
    }

    // Support partial updates for shortlet fields.
    // Flatten nested master-payload structures (floor_plan, pricing, location)
    // into top-level Prisma fields if provided.
    const prismaData: Record<string, unknown> = { ...validated };

    if (body.floor_plan && typeof body.floor_plan === 'object') {
      const fp = body.floor_plan;
      if (fp.guests_count !== undefined) prismaData.guests_count = fp.guests_count;
      if (fp.beds_count !== undefined) prismaData.beds_count = fp.beds_count;
      if (fp.bedrooms_count !== undefined) prismaData.bedrooms_count = fp.bedrooms_count;
      if (fp.bathrooms_count !== undefined) prismaData.bathrooms_count = fp.bathrooms_count;
    }

    if (body.pricing && typeof body.pricing === 'object') {
      const p = body.pricing;
      if (p.base_price !== undefined) prismaData.price = p.base_price;
      if (p.weekend_pricing !== undefined) prismaData.weekend_pricing = p.weekend_pricing;
    }

    if (body.location && typeof body.location === 'object') {
      const loc = body.location;
      if (loc.formatted_address !== undefined) prismaData.address = loc.formatted_address;
    }

    // Update listing
    let updated;
    try {
      updated = await prisma.listing.update({
        where: { id },
        data: prismaData,
        include: {
          owner: {
            select: {
              id: true,
              fullName: true,
              email: true,
              phone: true,
            },
          },
          images: true,
          verification: true,
        },
      });
    } catch (error: unknown) {
      const limitResponse = quotaError(error);
      if (limitResponse) return limitResponse;
      console.warn('Shortlet listing update warning (missing Prisma fields?):', error);
      const safeData = { ...prismaData };
      for (const field of [
        'guests_count', 'beds_count', 'privacy_type', 'property_structure', 'booking_model',
        'weekend_pricing', 'discounts', 'highlights', 'house_rules', 'safety_disclosures',
        'kyc_compliance', 'photos',
      ]) delete safeData[field];
      console.warn('Falling back to legacy fields only for shortlet listing update');
      updated = await prisma.listing.update({
        where: { id },
        data: safeData,
        include: {
          owner: {
            select: {
              id: true,
              fullName: true,
              email: true,
              phone: true,
            },
          },
          images: true,
          verification: true,
        },
      });
    }

    const targetUnitId = ((body as Record<string, unknown>).unitId as string | undefined) || listing.unitId || undefined;
    if (validated.status && validated.status !== listing.status) {
      if (targetUnitId) {
        await prisma.unit.update({
          where: { id: targetUnitId },
          data: { isListed: validated.status === 'active' },
        });
      } else if (validated.status !== 'active') {
        await prisma.unit.updateMany({
          where: { listingId: id },
          data: { isListed: false },
        });
      }
    }

    return NextResponse.json({
      success: true,
      message: 'Listing updated successfully',
      data: updated,
    });
  } catch (error: unknown) {
    const limitResponse = quotaError(error);
    if (limitResponse) return limitResponse;
    console.error('PATCH /api/listings/[id] error:', error);

    // Handle validation errors
    if (error instanceof ZodError) {
      return NextResponse.json(
        {
          success: false,
          error: 'Validation failed',
          details: error.issues,
        },
        { status: 400 }
      );
    }

    // Handle Prisma errors
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return NextResponse.json(
        { success: false, error: 'Listing not found' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// DELETE /api/listings/[id] - Delete listing (owner only)
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const mode = new URL(request.url).searchParams.get('mode');

    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Listing ID is required' },
        { status: 400 }
      );
    }

    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Unauthenticated' },
        { status: 401 }
      );
    }

    const listing = await prisma.listing.findUnique({
      where: { id },
      select: { ownerId: true, title: true, unitId: true },
    });

    if (!listing) {
      return NextResponse.json(
        { success: false, error: 'Listing not found' },
        { status: 404 }
      );
    }

    const isOwner = listing.ownerId === user.id;
    const isAdmin = user.role === 'admin';

    if (!isOwner && !isAdmin) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: You can only delete your own listings' },
        { status: 403 }
      );
    }

    const units = await prisma.unit.findMany({ where: { listingId: id }, select: { id: true } });

    if (mode === 'delete') {
      try {
        await prisma.$transaction(async (tx) => {
          const unitIds = units.map((unit) => unit.id);
          if (unitIds.length) {
            await tx.listing.deleteMany({ where: { unitId: { in: unitIds } } });
            await tx.unit.deleteMany({ where: { id: { in: unitIds } } });
          }
          await tx.listing.delete({ where: { id } });
        });
        return NextResponse.json({ success: true, message: `Property "${listing.title}" deleted` });
      } catch (error) {
        console.error('DELETE property failed:', error);
        return NextResponse.json({ error: 'Could not delete property. Resolve linked records and try again.' }, { status: 409 });
      }
    }

    // Deleting a unit-level listing only unpublishes the unit. It does not
    // delete or replace the unit record, and it never touches the property.
    if (listing.unitId) {
      await prisma.$transaction([
        prisma.unit.update({ where: { id: listing.unitId }, data: { isListed: false } }),
        prisma.listing.delete({ where: { id } }),
      ]);
      return NextResponse.json({
        success: true,
        message: `Listing "${listing.title}" deleted; the unit was kept and marked unlisted`,
      });
    }

    if (units.length > 0) {
      await prisma.$transaction([
        prisma.unit.updateMany({
          where: { id: { in: units.map((unit) => unit.id) } },
          data: { isListed: false },
        }),
        prisma.listing.update({
          where: { id },
          data: { status: 'draft' },
        }),
      ]);

      return NextResponse.json({
        success: true,
        message: `Marketplace listing for "${listing.title}" unpublished; the building and its units were kept`,
      });
    }

    await prisma.listing.delete({
      where: { id },
    });

    return NextResponse.json({
      success: true,
      message: `Listing "${listing.title}" deleted successfully`,
    });
  } catch (error) {
    const limitResponse = quotaError(error);
    if (limitResponse) return limitResponse;
    console.error('DELETE /api/listings/[id] error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}
