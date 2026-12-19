import { hasPermission, memberListingScope, type ListingScope } from './management';
import type { WorkspaceContext } from '@/lib/workspace-context';

const financePermissions = [
  'view_payments', 'view_financial_reports', 'view_financial_summaries',
  'view_rent_collection_summaries', 'view_payment_history', 'view_financial_statements',
  'view_expenditure_records',
];

/** Summaries and statements have separate checks. This only opens the overview. */
export function canViewFinanceOverview(permissions: string[]) {
  return financePermissions.some(permission => permissions.includes(permission));
}

/** Finance policy is independent of the platform role and of property editing access. */
export function ledgerScope(context: WorkspaceContext): ListingScope | null {
  if (!context.allowed || context.access === 'platform_admin') return null;
  if (context.access === 'owner') return { all: true, listingIds: [] };
  const { member } = context;
  if (!member) return null;
  const scope = memberListingScope(member);
  if (!scope) return null;
  if (member.role === 'manager' && hasPermission(member, 'view_payments')) return scope;
  if (member.role !== 'accountant') return null;
  // Older accountant invitations have no assignment snapshot.
  if (member.scope === 'current' && Array.isArray(member.propertyIds) && !member.propertyIds.length) {
    return { all: true, listingIds: [] };
  }
  return scope;
}
