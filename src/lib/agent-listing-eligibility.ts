/**
 * Marketplace adverts in these states still cover their assigned property or
 * units. A second advert must not be created over the same scope.
 */
export const ACTIVE_MARKETING_LISTING_STATUSES = [
  'draft',
  'pending_approval',
  'published',
] as const;

export function isActiveMarketingListingStatus(status: string) {
  return ACTIVE_MARKETING_LISTING_STATUSES.includes(
    status as (typeof ACTIVE_MARKETING_LISTING_STATUSES)[number],
  );
}

/**
 * Draft source assets remain available for agent marketing, but a suspended or
 * deleted source record is never eligible for publication.
 */
export function isEligiblePropertySourceStatus(status: string) {
  const normalized = status.toLowerCase();
  return normalized !== 'deleted' && normalized !== 'suspended';
}
