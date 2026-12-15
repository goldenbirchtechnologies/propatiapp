import { NextRequest, NextResponse } from 'next/server';
import { withAuth, successResponse, errorResponse } from '@/lib/api-auth';
import { plans, price } from '@/lib/plans';

export async function GET(request: NextRequest) {
  const auth = await withAuth(request, ['admin']);
  if (auth instanceof NextResponse) return auth;
  return successResponse({
    plans: Object.entries(plans).map(([id, plan]) => ({
      ...plan,
      id,
      currency: 'NGN',
      priceMonthly: plan.role === 'tenant' ? 0 : price(id, 'monthly'),
      priceYearly: plan.role === 'tenant' ? 0 : price(id, 'annual'),
      priceOnce: plan.role === 'tenant' ? price(id, 'once') : 0,
    })),
  });
}

export async function POST(request: NextRequest) {
  const auth = await withAuth(request, ['admin']);
  if (auth instanceof NextResponse) return auth;
  return errorResponse('Plans are versioned with the billing catalogue and database limits.', 410);
}
