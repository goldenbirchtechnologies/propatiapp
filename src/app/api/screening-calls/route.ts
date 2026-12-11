import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { z } from 'zod';

const listQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

const createSchema = z.object({
  listingId: z.string(),
  tenantId: z.string(),
  scheduledAt: z.string().datetime(),
  notes: z.string().optional(),
  meetingMethod: z.string().max(80).optional(),
  meetingLink: z.string().url().optional(),
  timeZone: z.string().max(80).optional(),
  consentStatus: z.string().max(40).optional(),
});

export async function GET(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  const { page, limit } = listQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams.entries()));
  const skip = (page - 1) * limit;

  const where = user.role === 'admin' ? {} : user.role === 'landlord' ? { landlordId: user.id } : { tenantId: user.id };
  const screenings = await prisma.screeningCall.findMany({
    where,
    orderBy: { scheduledAt: 'desc' },
    skip,
    take: limit,
    include: {
      listing: { select: { id: true, title: true, address: true, area: true, state: true, price: true, listingType: true, images: { where: { isCover: true }, take: 1, select: { url: true } } } },
      landlord: { select: { id: true, fullName: true } },
      tenant: { select: { id: true, fullName: true } },
    },
  });
  return NextResponse.json({ success: true, data: screenings });
}

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request, ['landlord', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  const body = await request.json().catch(() => null);
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 400 });
  }

  const { listingId, tenantId, scheduledAt, notes } = parsed.data;
  const [listing, tenant] = await Promise.all([
    prisma.listing.findFirst({ where: { id: listingId, ...(user.role === 'admin' ? {} : { ownerId: user.id }) } }),
    prisma.user.findUnique({ where: { id: tenantId }, select: { id: true, role: true } }),
  ]);

  if (!listing || !tenant || tenant.role !== 'tenant') {
    return NextResponse.json({ error: 'Listing or tenant not found' }, { status: 404 });
  }

  const call = await prisma.screeningCall.create({
    data: {
      listingId,
      landlordId: user.id,
      tenantId,
      scheduledAt: new Date(scheduledAt),
      notes: notes || null,
      meetingMethod: parsed.data.meetingMethod || 'Platform appointment',
      meetingLink: parsed.data.meetingLink || null,
      timeZone: parsed.data.timeZone || 'Africa/Lagos',
      consentStatus: parsed.data.consentStatus || 'not_requested',
    },
    include: {
      listing: {
        select: { id: true, title: true, area: true, state: true, price: true, listingType: true, images: { where: { isCover: true }, take: 1, select: { url: true } } },
      },
    },
  });

  return NextResponse.json({ success: true, data: call }, { status: 201 });
}
