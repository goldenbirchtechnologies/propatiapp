import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { withAuth } from '@/lib/api-auth';
import { effectivePlan } from '@/lib/billing';
import { plans, quotaError } from '@/lib/plans';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await withAuth(request);
    if (authResult instanceof NextResponse) return authResult;
    const { user } = authResult;

    const { id: listingId } = await params;

    const listing = await prisma.listing.findUnique({
      where: { id: listingId },
      select: { id: true },
    });

    if (!listing) {
      return NextResponse.json({ success: false, error: 'Listing not found' }, { status: 404 });
    }

    const saved = await prisma.$transaction(async (tx) => {
      const existing = await tx.savedListing.findUnique({
        where: { userId_listingId: { userId: user.id, listingId } },
        select: { id: true },
      });

      if (existing) {
        await tx.savedListing.delete({ where: { id: existing.id } });
        return false;
      }

      if (user.role === 'tenant') {
        const current = await effectivePlan(user.id, tx);
        const maximum = current ? plans[current]?.limits.searches : undefined;
        if (maximum !== undefined) {
          const [savedListings, savedSearches] = await Promise.all([
            tx.savedListing.count({ where: { userId: user.id } }),
            tx.savedSearch.count({ where: { userId: user.id } }),
          ]);
          if (savedListings + savedSearches >= maximum) {
            throw new Error(`PLAN_LIMIT:searches:${maximum}`);
          }
        }
      }

      await tx.savedListing.create({
        data: { userId: user.id, listingId },
      });
      return true;
    });

    return NextResponse.json({ success: true, saved });
  } catch (error) {
    console.error('POST /api/listings/[id]/save error:', error);
    return quotaError(error) ?? NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await withAuth(request);
    if (authResult instanceof NextResponse) return authResult;
    const { user } = authResult;

    const { id: listingId } = await params;

    const listing = await prisma.listing.findUnique({
      where: { id: listingId },
      select: { id: true },
    });

    if (!listing) {
      return NextResponse.json({ success: false, error: 'Listing not found' }, { status: 404 });
    }

    const existing = await prisma.savedListing.findUnique({
      where: { userId_listingId: { userId: user.id, listingId } },
    });

    if (!existing) {
      return NextResponse.json({ success: true, saved: false }, { status: 200 });
    }

    await prisma.savedListing.delete({
      where: { userId_listingId: { userId: user.id, listingId } },
    });

    return NextResponse.json({ success: true, saved: false }, { status: 200 });
  } catch (error) {
    console.error('DELETE /api/listings/[id]/save error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
