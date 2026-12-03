import { prisma } from '@/lib/prisma';

export type AgentMarketStatus = 'active' | 'paused' | 'expired' | 'withdrawn';

export interface AgentMarketListing {
  id: string;
  sourceListingId: string;
  title: string;
  description: string | null;
  address: string;
  area: string;
  state: string;
  city: string | null;
  listingType: string;
  propertyType: string | null;
  marketStatus: AgentMarketStatus;
  marketingStatus: string;
  approvalStatus: string;
  sourceStatus: string;
  price: number | null;
  pricePeriod: string | null;
  sizeSqm: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  coverImage: string | null;
  ownerName: string | null;
  verificationStatus: string;
  viewsCount: number;
  newEnquiries: number;
  openEnquiries: number;
  publishedAt: string;
  updatedAt: string;
  assignmentScope: string;
}

export interface AgentMarketOverview {
  listings: AgentMarketListing[];
  canCreateListing: boolean;
  generatedAt: string;
}

const PUBLISHED_HISTORY_STATUSES = [
  'published',
  'active',
  'paused',
  'expired',
  'withdrawn',
  'unpublished',
  'closed',
  'suspended',
] as const;

const NEW_ENQUIRY_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const CLOSED_LEAD_STAGES = ['converted', 'won', 'lost', 'closed'] as const;

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const numeric = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
}

function permissionsFor(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((permission): permission is string => typeof permission === 'string')
    : [];
}

function isWithinMandate(
  assignment: { effectiveFrom: Date | null; effectiveUntil: Date | null },
  now: Date,
): boolean {
  if (assignment.effectiveFrom && assignment.effectiveFrom.getTime() > now.getTime()) return false;
  if (assignment.effectiveUntil && assignment.effectiveUntil.getTime() <= now.getTime()) return false;
  return true;
}

function firstMediaUrl(media: unknown): string | null {
  if (!Array.isArray(media)) return null;
  for (const item of media) {
    if (typeof item === 'string' && item.trim()) return item;
    if (
      item &&
      typeof item === 'object' &&
      'url' in item &&
      typeof item.url === 'string' &&
      item.url.trim()
    ) {
      return item.url;
    }
  }
  return null;
}

function normaliseStatus(input: {
  marketingStatus: string;
  sourceStatus: string;
}): AgentMarketStatus {
  const marketingStatus = input.marketingStatus.toLowerCase();
  const sourceStatus = input.sourceStatus.toLowerCase();

  if (
    ['published', 'active'].includes(marketingStatus) &&
    sourceStatus === 'active'
  ) {
    return 'active';
  }
  if (['expired'].includes(marketingStatus)) return 'expired';
  if (
    ['withdrawn', 'closed', 'suspended', 'unpublished'].includes(marketingStatus) ||
    ['deleted', 'suspended'].includes(sourceStatus)
  ) {
    return 'withdrawn';
  }
  return 'paused';
}

/**
 * Loads one publication-scoped market dataset for the agent.
 *
 * A record must be an approved, previously published marketing listing tied to
 * an active mandate for this same agent. Drafts, pending submissions, assigned
 * assets without adverts, and other agents' inventory never enter this query.
 */
export async function loadAgentMarketOverview(agentId: string): Promise<AgentMarketOverview> {
  const now = new Date();
  const newEnquiryCutoff = new Date(now.getTime() - NEW_ENQUIRY_WINDOW_MS);

  const [marketingListings, createAssignments] = await Promise.all([
    prisma.marketingListing.findMany({
      where: {
        agentId,
        approvalStatus: 'approved',
        publishedAt: { not: null },
        status: { in: [...PUBLISHED_HISTORY_STATUSES] },
        assignment: {
          is: {
            agentId,
            status: 'active',
          },
        },
      },
      select: {
        id: true,
        title: true,
        description: true,
        ownerId: true,
        listingType: true,
        status: true,
        approvalStatus: true,
        price: true,
        pricePeriod: true,
        media: true,
        publishedAt: true,
        updatedAt: true,
        assignment: {
          select: {
            listingId: true,
            scope: true,
            effectiveFrom: true,
            effectiveUntil: true,
          },
        },
        owner: { select: { fullName: true } },
        sourceListing: {
          select: {
            id: true,
            ownerId: true,
            address: true,
            area: true,
            state: true,
            city: true,
            propertyType: true,
            status: true,
            bedrooms: true,
            bathrooms: true,
            sizeSqm: true,
            viewsCount: true,
            verificationTier: true,
            images: {
              where: { isCover: true },
              orderBy: { sortOrder: 'asc' },
              take: 1,
              select: { url: true },
            },
            property: {
              select: {
                photos: {
                  where: { isCover: true },
                  orderBy: { sortOrder: 'asc' },
                  take: 1,
                  select: { url: true },
                },
              },
            },
            verification: { select: { overallStatus: true } },
          },
        },
      },
      orderBy: [{ publishedAt: 'desc' }, { updatedAt: 'desc' }],
    }),
    prisma.agentAssignment.findMany({
      where: { agentId, status: 'active' },
      select: {
        permissions: true,
        effectiveFrom: true,
        effectiveUntil: true,
      },
    }),
  ]);

  const currentlyManaged = marketingListings.filter((listing) =>
    Boolean(
      isWithinMandate(listing.assignment, now) &&
        listing.assignment.listingId === listing.sourceListing.id &&
        listing.ownerId === listing.sourceListing.ownerId,
    ),
  );
  const sourceListingIds = Array.from(
    new Set(currentlyManaged.map((listing) => listing.sourceListing.id)),
  );

  const [newEnquiryCounts, openEnquiryCounts] =
    sourceListingIds.length > 0
      ? await Promise.all([
          prisma.agentLead.groupBy({
            by: ['listingId'],
            where: {
              agentId,
              listingId: { in: sourceListingIds },
              source: { not: 'manual' },
              stage: 'new',
              createdAt: { gte: newEnquiryCutoff },
            },
            _count: { _all: true },
          }),
          prisma.agentLead.groupBy({
            by: ['listingId'],
            where: {
              agentId,
              listingId: { in: sourceListingIds },
              source: { not: 'manual' },
              stage: { notIn: [...CLOSED_LEAD_STAGES] },
            },
            _count: { _all: true },
          }),
        ])
      : [[], []];

  const enquiryCounts = new Map<string, { newEnquiries: number; openEnquiries: number }>();
  for (const listingId of sourceListingIds) {
    enquiryCounts.set(listingId, { newEnquiries: 0, openEnquiries: 0 });
  }
  for (const count of newEnquiryCounts) {
    if (!count.listingId) continue;
    const current = enquiryCounts.get(count.listingId);
    if (current) current.newEnquiries = count._count._all;
  }
  for (const count of openEnquiryCounts) {
    if (!count.listingId) continue;
    const current = enquiryCounts.get(count.listingId);
    if (current) current.openEnquiries = count._count._all;
  }

  const listings: AgentMarketListing[] = currentlyManaged.map((listing) => {
    const source = listing.sourceListing;
    const enquiries = enquiryCounts.get(source.id) ?? {
      newEnquiries: 0,
      openEnquiries: 0,
    };
    const coverImage =
      firstMediaUrl(listing.media) ??
      source.images[0]?.url ??
      source.property?.photos[0]?.url ??
      null;

    return {
      id: listing.id,
      sourceListingId: source.id,
      title: listing.title,
      description: listing.description,
      address: source.address,
      area: source.area,
      state: source.state,
      city: source.city,
      listingType: String(listing.listingType),
      propertyType: source.propertyType ? String(source.propertyType) : null,
      marketStatus: normaliseStatus({
        marketingStatus: listing.status,
        sourceStatus: source.status,
      }),
      marketingStatus: listing.status,
      approvalStatus: listing.approvalStatus,
      sourceStatus: source.status,
      price: toNumber(listing.price),
      pricePeriod: listing.pricePeriod,
      sizeSqm: toNumber(source.sizeSqm),
      bedrooms: source.bedrooms,
      bathrooms: source.bathrooms,
      coverImage,
      ownerName: listing.owner.fullName,
      verificationStatus: source.verification?.overallStatus ?? source.verificationTier,
      viewsCount: source.viewsCount,
      newEnquiries: enquiries.newEnquiries,
      openEnquiries: enquiries.openEnquiries,
      publishedAt: listing.publishedAt?.toISOString() ?? listing.updatedAt.toISOString(),
      updatedAt: listing.updatedAt.toISOString(),
      assignmentScope: listing.assignment.scope,
    };
  });

  const canCreateListing = createAssignments.some(
    (assignment) =>
      isWithinMandate(assignment, now) &&
      permissionsFor(assignment.permissions).includes('create_marketing_listing'),
  );

  return {
    listings,
    canCreateListing,
    generatedAt: now.toISOString(),
  };
}
