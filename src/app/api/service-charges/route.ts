import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { withAuth, errorResponse, type AuthenticatedRequest } from '@/lib/api-auth';
import { createServiceChargeSchema } from '@/lib/validators.commercial';
import { getOrgPropertyAccess } from '@/lib/org-property-access';

export async function GET(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult as AuthenticatedRequest;

  try {
    const where: Record<string, unknown> = {};
    if (user.role === 'estate_manager') {
      where.estateManagerId = user.id;
    } else if (user.role === 'landlord') {
      where.listing = { ownerId: user.id };
    } else if (user.role !== 'admin') {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    const searchParams = request.nextUrl.searchParams;
    const status = searchParams.get('status');
    const listingId = searchParams.get('listingId');
    const orgId = searchParams.get('orgId');

    if (status) where.status = status;
    if (listingId) where.listingId = listingId;
    if (orgId) where.organizationId = orgId;

    const charges = await prisma.serviceCharge.findMany({
      where,
      orderBy: { dueDate: 'desc' },
      include: {
        listing: { select: { id: true, title: true, address: true } },
        organization: { select: { id: true, name: true } },
        estateManager: { select: { id: true, fullName: true } },
      },
    });

    return NextResponse.json({ charges });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request, ['estate_manager', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult as AuthenticatedRequest;

  try {
    if (user.role !== 'estate_manager' && user.role !== 'admin') {
      return NextResponse.json({ error: 'Only estate managers and admins can create service charges' }, { status: 403 });
    }

    const body = await request.json();
    const validated = createServiceChargeSchema.parse(body);

    const access = await getOrgPropertyAccess(user, validated.organizationId, 'manage');
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const listing = await prisma.listing.findFirst({
      where: {
        id: validated.listingId,
        orgListings: { some: { orgId: validated.organizationId } },
        status: { not: 'deleted' },
      },
      select: { id: true },
    });

    if (!listing) {
      return NextResponse.json({ error: 'Listing not found' }, { status: 404 });
    }

    const charge = await prisma.serviceCharge.create({
      data: {
        listingId: validated.listingId,
        organizationId: validated.organizationId,
        estateManagerId: user.id,
        period: validated.period,
        amount: validated.amount,
        currency: validated.currency,
        dueDate: new Date(validated.dueDate),
        description: validated.description,
      },
      include: {
        listing: { select: { id: true, title: true, address: true } },
        organization: { select: { id: true, name: true } },
        estateManager: { select: { id: true, fullName: true } },
      },
    });

    return NextResponse.json({ charge }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
