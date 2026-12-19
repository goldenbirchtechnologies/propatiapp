import { getAgentPermissionListingIds, getAgentPropertyPermissionListingIds } from '@/lib/agent-access';
import { includesListing, managerListingScope, type MemberGrant } from './management';

export const applicationReviewPermissions = [
  'view_applications', 'add_screening_notes', 'recommend_application_decision',
] as const;

/** Both the agent dashboard and the API include direct and property mandates. */
export async function agentApplicationListingIds(agentId: string) {
  const [direct, viaProperty] = await Promise.all([
    getAgentPermissionListingIds(agentId, ...applicationReviewPermissions),
    getAgentPropertyPermissionListingIds(agentId, ...applicationReviewPermissions),
  ]);
  return [...new Set([...direct, ...viaProperty])];
}

export function receivesApplicationNotice(member: MemberGrant, listingId: string) {
  return includesListing(managerListingScope(member), listingId);
}
