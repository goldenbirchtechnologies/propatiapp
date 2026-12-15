import { effectivePlan } from './billing';
import { plans, rolePlans } from './plans';
import { NextResponse } from 'next/server';

export async function requirePlan(userId: string, minimum: string) {
  const current = await effectivePlan(userId);
  const ids = rolePlans(plans[minimum].role);
  if (current === null || ids.indexOf(current) >= ids.indexOf(minimum)) return null;
  return NextResponse.json(
    {
      error: 'Upgrade to ' + plans[minimum].name + ' to use this feature.',
      code: 'FEATURE_GATED',
      upgrade: '/subscription',
    },
    { status: 403 },
  );
}
