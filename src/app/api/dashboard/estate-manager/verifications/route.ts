import { NextRequest, NextResponse } from 'next/server';
import { activeSeatWhere } from '@/lib/domains/management';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  const authResult = await withAuth(request, ['estate_manager', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const ownedOrg = await prisma.organisation.findFirst({
      where: { ownerId: user.id },
      select: { id: true },
    });

    const membership = ownedOrg
      ? null
      : await prisma.orgMember.findFirst({
          where: { userId: user.id, ...activeSeatWhere },
          select: { orgId: true },
        });

    const orgId = request.nextUrl.searchParams.get('orgId') || ownedOrg?.id || membership?.orgId;
    if (orgId) {
      const authorized = await prisma.organisation.findFirst({
        where: { id: orgId, OR: [{ ownerId: user.id }, { members: { some: { userId: user.id, ...activeSeatWhere } } }] },
        select: { id: true },
      });
      if (!authorized) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    const verifications = await prisma.verification.findMany({
      where: {
        OR: [
          { ownerId: user.id },
          ...(orgId ? [{ listing: { orgListings: { some: { orgId } } } }] : []),
        ],
      },
      include: {
        listing: { select: { id: true, title: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 200,
    });

    const business = orgId ? await prisma.businessVerification.findMany({
      where: { entityType: 'organisation', entityId: orgId },
      select: { id: true, status: true, companyName: true, cacNumber: true, documents: true, submittedAt: true, reviewedAt: true, adminNotes: true },
      orderBy: { submittedAt: 'desc' }, take: 20,
    }) : [];

    return NextResponse.json({ data: verifications, business: business.map(({ adminNotes, ...record }) => ({ ...record, rejectionReason: record.status === 'rejected' ? adminNotes : null })) });
  } catch (e) {
    console.error('[verifications] GET failed:', e);
    return NextResponse.json({ error: 'Failed to load verifications' }, { status: 500 });
  }
}
