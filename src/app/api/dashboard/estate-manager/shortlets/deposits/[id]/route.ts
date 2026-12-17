import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { errorResponse, withAuth } from '@/lib/api-auth';
import { requirePlan } from '@/lib/entitlements';
import { getScopedShortletListing } from '@/lib/shortlet-finance';

const reviewSchema = z.object({
  status: z.enum(['held', 'deduction_pending', 'partially_refunded', 'fully_refunded', 'settled']),
  deductionAmount: z.coerce.number().min(0).finite().optional(),
  releasedAmount: z.coerce.number().min(0).finite().optional(),
  deductionReason: z.string().trim().max(2000).nullable().optional(),
});

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const authResult = await withAuth(request, ['estate_manager', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const input = reviewSchema.parse(await request.json());
    const deposit = await prisma.shortletSecurityDeposit.findUnique({ where: { id: (await context.params).id }, select: { id: true, listingId: true, amount: true, reconciliationStatus: true } });
    if (!deposit) return errorResponse('Security deposit not found.', 404);
    const listing = await getScopedShortletListing(user.id, user.role, deposit.listingId);
    if (!listing) return errorResponse('You do not have access to this shortlet deposit.', 403);
    const denied = await requirePlan(listing.orgListings[0]?.org.ownerId ?? listing.ownerId ?? user.id, 'ESTATE_GROWTH');
    if (denied) return denied;
    if (deposit.reconciliationStatus === 'reconciled') return errorResponse('A reconciled deposit cannot be changed.', 409);

    const deductionAmount = new Prisma.Decimal(input.deductionAmount ?? 0);
    const releasedAmount = new Prisma.Decimal(input.releasedAmount ?? 0);
    if (deductionAmount.add(releasedAmount).gt(deposit.amount)) return errorResponse('Released amount plus deductions cannot exceed the deposit.', 422);

    const reviewed = await prisma.shortletSecurityDeposit.update({
      where: { id: deposit.id },
      data: {
        status: input.status,
        deductionAmount,
        releasedAmount,
        deductionReason: input.deductionReason,
        reviewedById: user.id,
        reviewedAt: new Date(),
        releasedAt: ['partially_refunded', 'fully_refunded', 'settled'].includes(input.status) ? new Date() : undefined,
      },
      select: { id: true, status: true, deductionAmount: true, releasedAmount: true, reconciliationStatus: true },
    });
    return NextResponse.json({ deposit: reviewed });
  } catch (error) {
    if (error instanceof z.ZodError) return errorResponse(error.issues[0]?.message || 'Invalid deposit review.', 400);
    console.error('[shortlet-deposits] review failed:', error);
    return errorResponse('The security deposit review could not be saved.', 500);
  }
}
