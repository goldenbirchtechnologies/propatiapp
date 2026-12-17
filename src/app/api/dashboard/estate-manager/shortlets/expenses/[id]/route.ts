import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { errorResponse, withAuth } from '@/lib/api-auth';
import { requirePlan } from '@/lib/entitlements';
import { getScopedShortletListing } from '@/lib/shortlet-finance';

const reviewSchema = z.object({ status: z.enum(['approved', 'rejected']) });

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const authResult = await withAuth(request, ['estate_manager', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const input = reviewSchema.parse(await request.json());
    const expense = await prisma.shortletExpense.findUnique({ where: { id: (await context.params).id }, select: { id: true, listingId: true, reconciliationStatus: true, approvalStatus: true } });
    if (!expense) return errorResponse('Expense not found.', 404);
    const listing = await getScopedShortletListing(user.id, user.role, expense.listingId);
    if (!listing) return errorResponse('You do not have access to this shortlet expense.', 403);
    const denied = await requirePlan(listing.orgListings[0]?.org.ownerId ?? listing.ownerId ?? user.id, 'ESTATE_GROWTH');
    if (denied) return denied;
    if (expense.reconciliationStatus === 'reconciled') return errorResponse('A reconciled expense cannot be changed.', 409);

    const reviewed = await prisma.shortletExpense.update({
      where: { id: expense.id },
      data: input.status === 'approved'
        ? { status: 'approved', approvalStatus: 'approved', approvedById: user.id, approvedAt: new Date() }
        : { status: 'rejected', approvalStatus: 'rejected', approvedById: user.id, approvedAt: new Date() },
      select: { id: true, status: true, approvalStatus: true, reconciliationStatus: true },
    });
    return NextResponse.json({ expense: reviewed });
  } catch (error) {
    if (error instanceof z.ZodError) return errorResponse(error.issues[0]?.message || 'Invalid expense review.', 400);
    console.error('[shortlet-expenses] review failed:', error);
    return errorResponse('The expense review could not be saved.', 500);
  }
}
