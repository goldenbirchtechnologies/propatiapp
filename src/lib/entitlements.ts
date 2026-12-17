import { effectivePlan } from './billing';
import { plans, rolePlans, type PlanId } from './plans';
import { prisma } from './prisma';
import { NextResponse } from 'next/server';

/**
 * Paid capabilities are mapped to the minimum catalogue plan here rather than
 * being inferred from display copy in plans.json. Every server entry point can
 * therefore use the same effective-plan decision, including expired accounts.
 */
export const featureMinimumPlans = {
  'landlord.delegated_management': 'LANDLORD_PRO',
  'landlord.financial_reports': 'LANDLORD_PRO',
  'landlord.revenue_forecasts': 'LANDLORD_PRO',
  'agent.follow_up_reminders': 'AGENT_PRO',
  'agent.listing_analytics': 'AGENT_PRO',
  'agent.delegated_team': 'AGENT_PRO',
  'agent.boosts': 'AGENT_PRO',
  'estate.bulk_import': 'ESTATE_STARTER',
  'estate.automated_billing': 'ESTATE_STARTER',
  'estate.maintenance_workflows': 'ESTATE_STARTER',
  'estate.utilities': 'ESTATE_GROWTH',
  'estate.shortlets': 'ESTATE_GROWTH',
  'estate.advanced_reports': 'ESTATE_GROWTH',
} as const satisfies Record<string, PlanId>;

export type FeatureKey = keyof typeof featureMinimumPlans;

export function planMeetsMinimum(current: string | null, minimum: string) {
  const required = plans[minimum];
  if (!required) return false;

  // effectivePlan returns null for platform admins. They are not customers and
  // must retain operational access for support and moderation workflows.
  if (current === null) return true;

  const ids = rolePlans(required.role);
  const currentIndex = ids.indexOf(current);
  const minimumIndex = ids.indexOf(minimum);
  return currentIndex >= 0 && minimumIndex >= 0 && currentIndex >= minimumIndex;
}

export async function hasPlanAtLeast(userId: string, minimum: PlanId | string) {
  const current = await effectivePlan(userId);
  return planMeetsMinimum(current, minimum);
}

export async function hasFeatureAccess(userId: string, feature: FeatureKey) {
  return hasPlanAtLeast(userId, featureMinimumPlans[feature]);
}

export async function requirePlan(userId: string, minimum: PlanId | string) {
  const required = plans[minimum];
  if (!required) {
    return NextResponse.json({ error: 'Unknown subscription feature.' }, { status: 500 });
  }

  if (await hasPlanAtLeast(userId, minimum)) return null;

  return NextResponse.json(
    {
      error: 'Upgrade to ' + required.name + ' to use this feature.',
      code: 'FEATURE_GATED',
      upgrade: '/subscription',
    },
    { status: 403 },
  );
}

export async function requireFeature(userId: string, feature: FeatureKey) {
  return requirePlan(userId, featureMinimumPlans[feature]);
}

/** Resolve organisation-owned subscriptions for estate-manager members. */
export async function requireOrganisationPlan(orgId: string, minimum: PlanId | string) {
  const organisation = await prisma.organisation.findUnique({
    where: { id: orgId },
    select: { ownerId: true },
  });
  if (!organisation) return NextResponse.json({ error: 'Organisation not found.' }, { status: 404 });
  return requirePlan(organisation.ownerId, minimum);
}
