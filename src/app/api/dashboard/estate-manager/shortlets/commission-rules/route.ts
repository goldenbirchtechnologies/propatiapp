import { requirePlan } from '@/lib/entitlements';
import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { errorResponse, withAuth } from '@/lib/api-auth';
import { getScopedShortletListing } from '@/lib/shortlet-finance';

const ruleSchema = z.object({
  listingId: z.string().cuid(),
  name: z.string().trim().min(2).max(120),
  basis: z.enum(['gross_revenue', 'net_revenue']),
  commissionType: z.enum(['percentage', 'fixed']),
  rate: z.coerce.number().min(0).finite().max(1000000000),
  effectiveFrom: z.coerce.date().optional(),
  effectiveTo: z.coerce.date().nullable().optional(),
}).superRefine((value, context) => {
  if (value.commissionType === 'percentage' && value.rate > 100) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'Percentage commission cannot exceed 100%.', path: ['rate'] });
  }
  if (value.effectiveTo && value.effectiveFrom && value.effectiveTo <= value.effectiveFrom) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'The end date must be after the start date.', path: ['effectiveTo'] });
  }
});

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request, ['estate_manager', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const input = ruleSchema.parse(await request.json());
    const listing = await getScopedShortletListing(user.id, user.role, input.listingId);
    if (!listing) return errorResponse('You do not have access to this shortlet property.', 403);
    if (user.role !== 'admin') {
      const denied = await requirePlan(listing.orgListings[0]?.org.ownerId ?? user.id, 'ESTATE_GROWTH');
      if (denied) return denied;
    }
    const rule = await prisma.shortletCommissionRule.create({
      data: {
        organisationId: listing.orgListings[0]?.orgId,
        listingId: listing.id,
        ownerId: listing.ownerId,
        createdById: user.id,
        name: input.name,
        basis: input.basis,
        commissionType: input.commissionType,
        rate: new Prisma.Decimal(input.rate),
        effectiveFrom: input.effectiveFrom ?? new Date(),
        effectiveTo: input.effectiveTo,
        isActive: true,
      },
      select: { id: true, name: true, commissionType: true, rate: true, isActive: true },
    });
    return NextResponse.json({ rule }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return errorResponse(error.issues[0]?.message || 'Invalid commission rule.', 400);
    console.error('[shortlet-commission-rules] create failed:', error);
    return errorResponse('The commission rule could not be saved.', 500);
  }
}
