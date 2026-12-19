import { Building2, ContactRound, DoorOpen, House, ListChecks, UsersRound } from 'lucide-react';
import type { Account } from '@/components/useSubscriptionCenter';
import { money, plans, price, rolePlans } from '@/lib/plans';

export const estatePlans = rolePlans('estate_manager');
export const [free, starter] = estatePlans;
export const annualSaving = Math.round(
  100 * (1 - price(starter, 'annual') / (12 * price(starter, 'monthly'))),
);

export const metrics = [
  ['estates', House],
  ['buildings', Building2],
  ['units', DoorOpen],
  ['residents', ContactRound],
  ['listings', ListChecks],
  ['seats', UsersRound],
] as const;

export function collectionFee(id: string) {
  const { feeBps, cap } = plans[id];
  return { rate: `${feeBps / 100}%`, cap: money(cap * 100) };
}

// The API resolves the effective plan, including the grace period after a failed renewal.
export function accountState({ account, current }: Account) {
  if (!account) return 'Free';
  if (current !== account.plan || account.cadence === 'expired') return 'Expired';
  if (account.cadence === 'trial') return 'Trial';
  if (Date.parse(account.end) <= Date.now()) return 'Renewal due';
  return account.autoRenew ? 'Active' : 'Auto-renew off';
}

export type AccountState = ReturnType<typeof accountState>;
