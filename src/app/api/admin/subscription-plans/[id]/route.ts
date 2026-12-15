import { NextRequest, NextResponse } from 'next/server';
import { withAuth, successResponse, errorResponse } from '@/lib/api-auth';
import { plans, price } from '@/lib/plans';

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request, ['admin']);
  if (auth instanceof NextResponse) return auth;
  const { id } = await context.params;
  if (!Object.prototype.hasOwnProperty.call(plans, id)) return errorResponse('Unknown plan', 404);
  const plan = plans[id];
  return successResponse({
    ...plan,
    id,
    currency: 'NGN',
    priceMonthly: plan.role === 'tenant' ? 0 : price(id, 'monthly'),
    priceYearly: plan.role === 'tenant' ? 0 : price(id, 'annual'),
    priceOnce: plan.role === 'tenant' ? price(id, 'once') : 0,
  });
}

export async function PATCH(request: NextRequest) {
  const auth = await withAuth(request, ['admin']);
  if (auth instanceof NextResponse) return auth;
  return errorResponse('Plans are versioned with the billing catalogue and database limits.', 410);
}
export const DELETE = PATCH;
