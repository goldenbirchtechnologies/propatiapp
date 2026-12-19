import { Building2, ContactRound, UsersRound, Zap } from 'lucide-react';
import type { Account } from '@/components/useSubscriptionCenter';
import { rolePlans } from '@/lib/plans';

export const agentPlans = rolePlans('agent');
export const [free, pro, agency] = agentPlans;

export const metrics = [
  ['listings', Building2],
  ['leads', ContactRound],
  ['boosts', Zap],
  ['seats', UsersRound],
] as const;

// The server's effective plan already accounts for the renewal grace period.
export function accountStatus({ current, account }: Account) {
  if (!account) return 'Free';
  if (account.cadence === 'expired' || current !== account.plan) return 'Expired';
  if (account.cadence === 'trial') return 'Trial';
  if (Date.parse(account.end) <= Date.now()) return 'Renewal due';
  return account.autoRenew ? 'Active' : 'Auto-renew off';
}

export type Status = ReturnType<typeof accountStatus>;
