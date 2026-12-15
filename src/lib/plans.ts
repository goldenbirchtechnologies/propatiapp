import catalog from '@/config/plans.json';
import type { BillingAccount } from '@prisma/client';

export type PlanId = keyof typeof catalog;
export const plans: Record<
  string,
  {
    role: string;
    name: string;
    monthly: number;
    limits: Record<string, number>;
    features: string[];
    feeBps: number;
    cap: number;
  }
> = catalog;
export const labels: Record<string, string> = {
  properties: 'Properties',
  propertyDrafts: 'Draft properties',
  drafts: 'Draft listings',
  listings: 'Active listings',
  seats: 'Team seats',
  assignments: 'Agent assignments',
  estates: 'Estates',
  buildings: 'Buildings',
  units: 'Managed units',
  residents: 'Residents',
  applications: 'Open applications',
  searches: 'Saved searches',
  boosts: 'Boosts per month',
  leads: 'Leads per month',
};
export const day = 86400000;
export const money = (kobo: number) =>
  new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(kobo / 100);
export function rolePlans(role: string) {
  return Object.keys(plans).filter((id) => plans[id].role === role);
}
export function price(id: string, cadence: string) {
  return plans[id].monthly * (cadence === 'annual' ? 1020 : 100);
}
export function periodEnd(start: Date, cadence: string) {
  const date = new Date(start);
  if (cadence === 'once') return new Date('9999-12-31T00:00:00Z');
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + (cadence === 'annual' ? 12 : 1));
  date.setUTCDate(
    Math.min(
      start.getUTCDate(),
      new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate(),
    ),
  );
  return date;
}
export function currentPlan(
  role: string,
  a: BillingAccount | null,
  verified = true,
  now = Date.now(),
) {
  const ids = rolePlans(role);
  if (!ids.length) return null;
  if (
    !a ||
    a.cadence === 'expired' ||
    !ids.includes(a.plan) ||
    a.end.getTime() + (a.autoRenew ? 7 * day : 0) <= now ||
    (!verified && role === 'tenant')
  )
    return ids[0];
  return a.plan;
}

export class BillingError extends Error {}
export function quote(
  role: string,
  a: BillingAccount | null,
  id: string,
  cadence: string,
  now: Date,
  renewal = false,
) {
  const ids = rolePlans(role);
  if (
    !ids.includes(id) ||
    !plans[id].monthly ||
    !(role === 'tenant' ? cadence === 'once' : ['monthly', 'annual'].includes(cadence))
  )
    throw new BillingError('Choose a valid plan and billing interval.');
  let amount = price(id, cadence);
  let start = now,
    end = periodEnd(start, cadence);
  if (a && ids.includes(a.plan) && a.cadence !== 'trial' && a.end > now) {
    if (role === 'tenant') throw new BillingError('Verification already purchased.');
    const difference = amount - price(a.plan, a.cadence);
    if (cadence !== a.cadence || difference <= 0)
      throw new BillingError('Schedule this change for your next renewal.');
    start = a.start;
    end = a.end;
    amount = Math.round((difference * (+end - +now)) / (+end - +start));
    if (amount < 10000)
      throw new BillingError('Schedule the change for renewal. The prorated amount is below ₦100.');
  } else if (a && renewal) {
    start = a.end;
    end = periodEnd(start, cadence);
  }
  const vat = process.env.BILLING_VAT_ENABLED === 'true' ? Math.round(amount * 0.075) : 0;
  return { plan: id, cadence, start, end, amount, vat };
}
export function quotaError(e: unknown) {
  const match = String(e).match(/PLAN_LIMIT:(\w+):(\d+)/);
  if (!match) return null;
  return limitReached(match[1], Number(match[2]));
}

export function limitReached(metric: string, maximum: number) {
  return Response.json(
    {
      code: 'FEATURE_GATED',
      error:
        (labels[metric] || metric) +
        ' limit reached (' +
        maximum +
        '). Free a slot or change your subscription.',
      upgrade: '/subscription',
    },
    { status: 403 },
  );
}
