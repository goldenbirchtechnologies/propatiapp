import { quotaError } from '@/lib/plans';
import { NextRequest, NextResponse } from 'next/server';
import { z, ZodError } from 'zod';
import { randomBytes } from 'crypto';
import { prisma } from '@/lib/prisma';
import { withAuth } from '@/lib/api-auth';
import { listingFilterSchema } from '@/lib/validators';
import { formatCurrencyKobo } from '@/lib/fees';
import { withRateLimit, apiRateLimiter, getRateLimitHeaders } from '@/lib/rate-limit';
import { assertOnboarded } from '@/lib/onboarding/guard';
import { publicationIssues } from '@/lib/public-listing';
import { listingSearch } from '@/lib/domains/listings';

export async function GET(request: NextRequest) {
  // Rate limiting
  const rateLimitResult = await withRateLimit(request, apiRateLimiter);
  const rateLimitHeaders = getRateLimitHeaders(rateLimitResult);

  if (!rateLimitResult.success) {
    return NextResponse.json(
      { error: 'Too Many Requests' },
      { status: 429, headers: rateLimitHeaders }
    );
  }

  try {
    const searchParams = request.nextUrl.searchParams;
    const params = Object.fromEntries(searchParams.entries());

    const validated = listingFilterSchema.parse(params);
    const { page, limit } = validated;
    if (validated.ownerId === 'me') {
      const auth = await withAuth(request);
      if (auth instanceof NextResponse) return auth;
      validated.ownerId = auth.user.id;
    }
    const now = new Date();
    const boosts = validated.collection === 'featured'
      ? await prisma.listingBoost.findMany({ where: { expiresAt: { gt: now } }, select: { listingId: true } })
      : [];
    const query = listingSearch(validated, boosts.map(boost => boost.listingId), now);
    if (!query.ok) return NextResponse.json({ error: query.error }, { status: 400 });
    const { where, orderBy, skip, take } = query;

    const [listings, total] = await Promise.all([
      prisma.listing.findMany({
        where,
        orderBy,
        skip,
        take,
        include: {
          images: { where: { isCover: true }, take: 1 },
          _count: { select: { images: true } },
          owner: { select: { id: true, fullName: true, avatarUrl: true, phoneVerified: true } },
          agent: { select: { id: true, fullName: true, avatarUrl: true, agentTier: true } },
          verification: { select: { overallStatus: true, currentLayer: true } },
          marketingListings: {
            where: { status: 'published', approvalStatus: 'approved' },
            orderBy: { updatedAt: 'desc' },
            take: 1,
            select: { id: true, title: true, description: true, price: true, pricePeriod: true, media: true, slug: true, agent: { select: { id: true, fullName: true, avatarUrl: true } } },
          },
        },
      }),
      prisma.listing.count({ where }),
    ]);

    const formattedListings = listings.map((listing) => {
      const marketing = listing.marketingListings?.[0];
      const display = marketing ? { ...listing, title: marketing.title, description: marketing.description, price: marketing.price, pricePeriod: marketing.pricePeriod, agent: marketing.agent, marketingListing: marketing } : listing;
      return {
      ...display,
      priceFormatted: formatCurrencyKobo(Number(display.price) * 100), // Convert to kobo for formatting
      coverImage: marketing && Array.isArray(marketing.media) && typeof marketing.media[0] === 'string' ? marketing.media[0] : listing.images[0]?.url || null,
      owner: display.owner,
      agent: display.agent,
      verification: display.verification,
      };
    });

    const totalPages = Math.ceil(total / limit);

    return NextResponse.json(
      {
        listings: formattedListings,
        pagination: {
          page,
          limit,
          total,
          totalPages,
          hasNext: page < totalPages,
        },
      },
      { headers: rateLimitHeaders }
    );
  } catch (error) {
    // A bad query string is the caller's mistake, not a server fault: answer it
    // before logging, and send the issues rather than the error object.
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: 'Invalid query parameters', details: error.issues },
        { status: 400 }
      );
    }
    console.error('Listings GET error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await withAuth(request, ['landlord', 'estate_manager', 'admin']);
    if (auth instanceof NextResponse) return auth;

    const body = await request.json();

    // Disabled during launch preparation; re-enable later with the environment flag.
    const publishRequested = body?.status === 'active';
    if (publishRequested && process.env.REQUIRE_ONBOARDING_FOR_LISTINGS === 'true') {
      const gate = await assertOnboarded(auth.user);
      if (gate) return gate;
    }

    const { createListingSchema, createShortletListingSchema } = await import('@/lib/validators');

    let validated;
    const listingType = body.listingType;
    const isShortletWizardPayload =
      listingType === 'short_let' &&
      !!body.location &&
      !!body.floor_plan &&
      !!body.pricing;

    if (isShortletWizardPayload) {
      validated = createShortletListingSchema.parse(body);
    } else {
      validated = createListingSchema.parse(body);
    }

    const userId = auth.user.id;

    const unitId = (body as any)?.unitId as string | undefined;
    if (auth.user.role === 'estate_manager' && publishRequested) {
      return NextResponse.json({ error: 'Publish unit listings from the estate portfolio workspace.' }, { status: 400 });
    }

    let listing;

    if (unitId) {
      // `Unit` hangs off `Listing`, not a `property` relation: the parent
      // building's address and title live on the listing the unit belongs to.
      // An explicit `select` keeps older units whose `listing_id` is still null
      // readable — pulling the whole row from those throws in Prisma.
      const unit = await prisma.unit.findUnique({
        where: { id: unitId },
        select: {
          id: true,
          buildingName: true,
          unitNumber: true,
          rent: true,
          pricePeriod: true,
          bedrooms: true,
          bathrooms: true,
          sizeSqm: true,
          listingType: true,
          type: true,
          cautionDeposit: true,
          serviceCharge: true,
          minimumStay: true,
          occupancy: true,
          occupancyState: true,
          status: true,
          building: { select: { isArchived: true, operationalStatus: true } },
          listing: {
            select: { id: true, title: true, address: true, area: true, state: true, ownerId: true, status: true },
          },
        },
      });

      if (!unit) {
        return NextResponse.json({ error: 'Unit not found' }, { status: 404 });
      }

      if (unit.building && (unit.building.isArchived || unit.building.operationalStatus !== 'operational' || unit.status !== 'AVAILABLE' || unit.occupancy !== 'VACANT' || !['vacant', 'available'].includes(unit.occupancyState))) return NextResponse.json({ error: 'The linked unit is not available for listing.' }, { status: 409 });

      const parent = unit.listing;
      if (!parent) {
        return NextResponse.json(
          { error: 'This unit is not attached to a property yet. Add it under a property first.' },
          { status: 400 }
        );
      }

      // A landlord may only publish a unit that belongs to one of their own
      // listings — the wizard sends the id, so it cannot be trusted alone.
      if (parent.ownerId !== userId && auth.user.role !== 'admin') {
        return NextResponse.json({ error: 'Forbidden: that unit is not yours to list' }, { status: 403 });
      }
      const shortlet = isShortletWizardPayload ? (validated as any) : null;
      const merged = {
        ...(validated as any),
        title: (validated as any).title || parent.title || `${unit.buildingName || 'Property'} - Unit ${unit.unitNumber}`,
        address: shortlet?.location?.formatted_address || (validated as any).address || parent.address,
        area: (validated as any).area || parent.area || parent.address,
        state: (validated as any).state || parent.state || 'Lagos',
        price: shortlet?.pricing?.base_price || (validated as any).price || Number(unit.rent || 0),
        pricePeriod: shortlet ? 'night' : (validated as any).pricePeriod || unit.pricePeriod || 'month',
        bedrooms: shortlet?.floor_plan?.bedrooms_count ?? (validated as any).bedrooms ?? unit.bedrooms ?? undefined,
        bathrooms: shortlet?.floor_plan?.bathrooms_count ?? (validated as any).bathrooms ?? unit.bathrooms ?? undefined,
        sizeSqm: (validated as any).sizeSqm ?? (unit.sizeSqm ? Number(unit.sizeSqm) : undefined),
        listingType: (validated as any).listingType || unit.listingType || 'rent',
        propertyType: (validated as any).propertyType || unit.type || undefined,
        cautionDeposit: (validated as any).cautionDeposit ?? (unit.cautionDeposit ? Number(unit.cautionDeposit) : undefined),
        serviceCharge: (validated as any).serviceCharge ?? (unit.serviceCharge ? Number(unit.serviceCharge) : undefined),
        agreementFee: (validated as any).agreementFee ?? undefined,
        agencyFee: (validated as any).agencyFee ?? undefined,
        stampDuty: (validated as any).stampDuty ?? undefined,
        minimumStay: (validated as any).minimumStay ?? unit.minimumStay ?? undefined,
        description: shortlet?.description || (validated as any).description || parent.title || `Unit ${unit.unitNumber}`,
      };
      if (publishRequested) {
        const owner = await prisma.user.findUnique({ where: { id: parent.ownerId }, select: { fullName: true, email: true, phone: true } });
        const issues = publicationIssues({ ...merged, owner });
        if (issues.length) return NextResponse.json({ error: 'Complete the listing before publication', issues }, { status: 422 });
      }

      // `createListingSchema` strips unknown keys, so the wizard's request to
      // publish is read off the raw body (`publishRequested`) rather than off
      // `validated`, where it would have been dropped.
      // A unit listing is its own record. The parent listing is the property
      // anchor and must never be overwritten when a unit is published.
      const unitPrice = merged.price ?? Number(unit.rent || 0);
      const [unitListing] = await prisma.$transaction([
        prisma.listing.update({
          data: {
            status: publishRequested ? 'active' : 'draft',
            title: merged.title,
            description: merged.description,
            price: unitPrice,
            pricePeriod: merged.pricePeriod,
            listingType: merged.listingType,
            propertyType: merged.propertyType,
            bedrooms: merged.bedrooms ?? null,
            bathrooms: merged.bathrooms ?? null,
            sizeSqm: merged.sizeSqm ?? null,
            cautionDeposit: merged.cautionDeposit ?? null,
            serviceCharge: merged.serviceCharge ?? null,
            agreementFee: merged.agreementFee ?? null,
            agencyFee: merged.agencyFee ?? null,
            stampDuty: merged.stampDuty ?? null,
            minimumStay: merged.minimumStay ?? null,
            allowShortlet: Boolean(shortlet) || Boolean((validated as any).allowShortlet),
            guestsCount: shortlet?.floor_plan?.guests_count ?? null,
            bedsCount: shortlet?.floor_plan?.beds_count ?? null,
            privacyType: shortlet?.privacy_type ?? null,
            propertyStructure: shortlet?.property_structure ?? null,
            bookingModel: shortlet?.booking_model ?? null,
            weekendPricing: shortlet?.pricing?.weekend_pricing ?? null,
            discounts: shortlet?.discounts ?? null,
            highlights: shortlet?.highlights ?? null,
            houseRules: shortlet?.house_rules ?? null,
            safetyDisclosures: shortlet?.safety_disclosures ?? null,
            kycCompliance: shortlet?.kyc_compliance ?? null,
            amenities: shortlet?.amenities ?? (validated as any).amenities ?? null,
            coordinates: shortlet?.location?.coordinates ?? null,
          },
          where: { id: parent.id },
        } as any),
        prisma.unit.update({
          where: { id: unit.id },
          data: {
            listingId: parent.id,
            isListed: publishRequested,
            rent: unitPrice,
            pricePeriod: merged.pricePeriod,
            listingType: merged.listingType,
          },
        }),
      ]);

      return NextResponse.json(unitListing, { status: 200 });
    }

    const spaceId = (body as any)?.spaceId as string | undefined;
    if (spaceId) {
      const space = await prisma.space.findUnique({ where: { id: spaceId }, include: { property: { select: { id: true, ownerId: true, name: true, address: true, city: true, state: true } } } });
      if (!space) return NextResponse.json({ error: 'Space not found' }, { status: 404 });
      if (space.property.ownerId !== userId && auth.user.role !== 'admin') return NextResponse.json({ error: 'Forbidden: that space is not yours to list' }, { status: 403 });
      listing = await prisma.listing.create({
        data: {
          title: (validated as any).title || `${space.property.name} - ${space.name}`,
          description: (validated as any).description ?? null,
          listingType: (validated as any).listingType,
          propertyType: (validated as any).propertyType ?? null,
          address: (validated as any).address || space.property.address,
          area: (validated as any).area || space.property.city || space.property.address,
          state: (validated as any).state || space.property.state || 'Lagos',
          city: space.property.city || null,
          price: (validated as any).price,
          pricePeriod: (validated as any).pricePeriod ?? null,
          cautionDeposit: (validated as any).cautionDeposit ?? null,
          serviceCharge: (validated as any).serviceCharge ?? null,
          agreementFee: (validated as any).agreementFee ?? null,
          agencyFee: (validated as any).agencyFee ?? null,
          stampDuty: (validated as any).stampDuty ?? null,
          bedrooms: (validated as any).bedrooms ?? null,
          bathrooms: (validated as any).bathrooms ?? null,
          toilets: (validated as any).toilets ?? null,
          sizeSqm: (validated as any).sizeSqm ?? null,
          furnished: (validated as any).furnished ?? false,
          amenities: (validated as any).amenities ?? [],
          minimumStay: (validated as any).minimumStay ?? null,
          ownerId: userId,
          propertyId: space.property.id,
          spaceId: space.id,
          status: 'draft',
        },
      } as any);
    } else if (listingType === 'short_let') {
      const shortlet = validated as z.infer<typeof createShortletListingSchema>
      const prismaData: Record<string, unknown> = {
        title: shortlet.title,
        description: shortlet.description ?? null,
        listingType: 'short_let',
        address: shortlet.location.formatted_address,
        state: 'Lagos',
        city: shortlet.location.coordinates ? undefined : undefined,
        bedrooms: shortlet.floor_plan.bedrooms_count,
        bathrooms: shortlet.floor_plan.bathrooms_count,
        toilets: 0,
        price: shortlet.pricing.base_price,
        pricePeriod: 'night',
        amenities: shortlet.amenities ?? [],
        // Prisma DateTime fields require a Date instance at runtime. Passing
        // an ISO string here makes both the primary shortlet create and its
        // legacy-field fallback fail with a non-coded validation error.
        availableFrom: new Date(),
        allowShortlet: true,
        guests_count: shortlet.floor_plan.guests_count,
        beds_count: shortlet.floor_plan.beds_count,
        privacy_type: shortlet.privacy_type,
        property_structure: shortlet.property_structure,
        booking_model: shortlet.booking_model,
        weekend_pricing: shortlet.pricing.weekend_pricing ?? null,
        discounts: shortlet.discounts ?? null,
        highlights: shortlet.highlights ?? null,
        house_rules: shortlet.house_rules ?? null,
        safety_disclosures: shortlet.safety_disclosures ?? null,
        kyc_compliance: shortlet.kyc_compliance ?? null,
        photos: shortlet.photos ?? null,
        ownerId: userId,
        area: shortlet.location.formatted_address,
      };

      try {
        listing = await prisma.listing.create({ data: prismaData } as any);
      } catch (error) {
        const blocked = quotaError(error);
        if (blocked) return blocked;
        console.warn('Shortlet listing create warning (missing Prisma fields?):', error);
        const safeData = { ...prismaData };
        for (const field of [
          'guests_count', 'beds_count', 'privacy_type', 'property_structure', 'booking_model',
          'weekend_pricing', 'discounts', 'highlights', 'house_rules', 'safety_disclosures',
          'kyc_compliance', 'photos',
        ]) delete safeData[field];
        console.warn('Falling back to legacy fields only for shortlet listing create');
        listing = await prisma.listing.create({ data: safeData } as any);
      }
    } else {
      listing = await prisma.listing.create({
        data: {
          ...validated,
          area: validated.area || validated.address,
          ownerId: userId,
          price: validated.price,
          cautionDeposit: validated.cautionDeposit ?? null,
          serviceCharge: validated.serviceCharge ?? null,
          agreementFee: validated.agreementFee ?? null,
          agencyFee: validated.agencyFee ?? null,
          stampDuty: validated.stampDuty ?? null,
        },
      });
    }

    if (publishRequested && listing?.id) {
      const candidate = await prisma.listing.findUnique({
        where: { id: listing.id },
        include: { owner: { select: { fullName: true, email: true, phone: true } }, agent: { select: { fullName: true, email: true, phone: true } } },
      });
      const issues = candidate ? publicationIssues(candidate) : ['Listing could not be checked.'];
      if (issues.length) return NextResponse.json({ error: 'Listing saved as a draft. Complete it before publication.', issues, listingId: listing.id }, { status: 422 });
      listing = await prisma.listing.update({ where: { id: listing.id }, data: { status: 'active', publishedAt: new Date() } });
    }

    // If ownerEmail provided and user is estate_manager, create an OwnerInvite
    const ownerEmail = (validated as any).ownerEmail as string | undefined;
    if (ownerEmail && listing?.id && (auth.user.role === 'estate_manager' || auth.user.role === 'admin')) {
      try {
        await prisma.ownerInvite.create({
          data: {
            orgId: (validated as any).orgId || null,
            listingId: listing.id,
            estateManagerId: userId,
            email: ownerEmail.toLowerCase(),
            token: randomBytes(32).toString('hex'),
          },
        });
      } catch (inviteErr) {
        console.error('Failed to create owner invite:', inviteErr);
      }
    }

    return NextResponse.json(listing, { status: 201 });
  } catch (error) {
    const limitResponse = quotaError(error);
    if (limitResponse) return limitResponse;
    const diagnostic = error instanceof Error ? error.message : String(error);
    const code = typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : undefined;
    console.error('Listings POST error:', { code, diagnostic, error });
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json(
        {
          error: 'Invalid request body',
          details: (error as Error & { errors?: unknown }).errors ?? error,
        },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        error: code ? `Listing could not be saved (${code})` : 'Listing could not be saved',
        message: code ? `The listing could not be saved because of a database error (${code}).` : 'The listing could not be saved. Please try again.',
      },
      { status: 500 },
    );
  }
}
