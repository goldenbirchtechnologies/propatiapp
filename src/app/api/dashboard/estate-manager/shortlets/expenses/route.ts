import { requirePlan } from '@/lib/entitlements';
import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { errorResponse, withAuth } from '@/lib/api-auth';
import { getScopedShortletListing } from '@/lib/shortlet-finance';

const expenseSchema = z.object({
  listingId: z.string().cuid(),
  propertyId: z.string().cuid().nullable().optional(),
  unitId: z.string().cuid().nullable().optional(),
  bookingId: z.string().cuid().nullable().optional(),
  category: z.string().trim().min(2).max(60),
  description: z.string().trim().min(3).max(2000),
  amount: z.coerce.number().positive().finite().max(1000000000),
  incurredAt: z.coerce.date().optional(),
  evidence: z.array(z.record(z.string(), z.unknown())).max(10).optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
});

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request, ['estate_manager', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const input = expenseSchema.parse(await request.json());
    const listing = await getScopedShortletListing(user.id, user.role, input.listingId);
    if (!listing) return errorResponse('You do not have access to this shortlet property.', 403);
    if (user.role !== 'admin') {
      const denied = await requirePlan(listing.orgListings[0]?.org.ownerId ?? user.id, 'ESTATE_GROWTH');
      if (denied) return denied;
    }
    if (input.propertyId && input.propertyId !== listing.propertyId) {
      return errorResponse('The property does not belong to this shortlet listing.', 422);
    }
    if (input.unitId) {
      const unit = await prisma.unit.findFirst({ where: { id: input.unitId, OR: [{ listingId: listing.id }, ...(listing.unitId ? [{ id: listing.unitId }] : [])] }, select: { id: true } });
      if (!unit) return errorResponse('The selected unit does not belong to this shortlet listing.', 422);
    }
    if (input.bookingId) {
      const booking = await prisma.booking.findFirst({ where: { id: input.bookingId, listingId: listing.id }, select: { id: true } });
      if (!booking) return errorResponse('The reservation does not belong to this shortlet listing.', 422);
    }

    const expense = await prisma.shortletExpense.create({
      data: {
        organisationId: listing.orgListings[0]?.orgId,
        listingId: listing.id,
        propertyId: input.propertyId ?? listing.propertyId,
        unitId: input.unitId ?? listing.unitId,
        bookingId: input.bookingId,
        category: input.category,
        description: input.description,
        amount: new Prisma.Decimal(input.amount),
        incurredAt: input.incurredAt ?? new Date(),
        evidence: input.evidence as Prisma.InputJsonValue | undefined,
        notes: input.notes,
        status: 'submitted',
        approvalStatus: 'pending',
        reconciliationStatus: 'unreconciled',
        submittedById: user.id,
      },
      select: { id: true, amount: true, approvalStatus: true, reconciliationStatus: true },
    });

    return NextResponse.json({ expense }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return errorResponse(error.issues[0]?.message || 'Invalid expense details.', 400);
    console.error('[shortlet-expenses] create failed:', error);
    return errorResponse('The expense could not be recorded.', 500);
  }
}
