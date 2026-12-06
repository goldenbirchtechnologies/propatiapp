import { prisma } from '@/lib/prisma';
import {
  loadAgentPortfolio,
  type Capability,
  type PortfolioEstate,
} from '@/lib/agent-workspace';

export type AgentListingState =
  | 'live'
  | 'draft'
  | 'pending_review'
  | 'paused'
  | 'unavailable'
  | 'expired'
  | 'not_listed';

export interface AgentListingWorkspaceRow {
  id: string;
  estateId: string;
  sourceListingId: string | null;
  marketingListingId: string | null;
  marketingCount: number;
  assignmentId: string | null;
  assignmentType: 'direct' | 'cobrokered';
  assignmentStatus: string;
  assignmentExpiresAt: string | null;
  title: string;
  address: string;
  area: string;
  state: string;
  propertyType: string;
  listingType: string | null;
  price: number;
  pricePeriod: string | null;
  coverImage: string | null;
  listingStatus: AgentListingState;
  sourceStatus: string;
  marketingStatus: string | null;
  approvalStatus: string | null;
  verificationStatus: string;
  ownerName: string | null;
  ownerEmail: string | null;
  inquiryCount: number;
  pendingInspectionCount: number;
  unitCount: number;
  vacantUnitCount: number;
  activeListingCount: number;
  updatedAt: string;
  capabilities: Capability[];
  canEditListing: boolean;
  canPublishListing: boolean;
  canManageMedia: boolean;
  canManageAvailability: boolean;
  canViewInquiries: boolean;
  canManageInspections: boolean;
  canViewDocuments: boolean;
  canCreateListing: boolean;
  attentionReasons: string[];
  workspaceHref: string;
}

export interface AgentAttentionItem {
  id: string;
  title: string;
  description: string;
  actionLabel: string;
  href: string;
  tone: 'info' | 'warning' | 'danger';
}

export interface AgentListingWorkspace {
  rows: AgentListingWorkspaceRow[];
  attentionItems: AgentAttentionItem[];
}

type MarketingRecord = Awaited<ReturnType<typeof loadMarketingListings>>[number];
type SourceListing = Awaited<ReturnType<typeof loadSourceListings>>[number];

function loadMarketingListings(agentId: string) {
  return prisma.marketingListing.findMany({
    where: { agentId },
    include: {
      sourceListing: {
        select: {
          id: true,
          propertyId: true,
          title: true,
          address: true,
          listingType: true,
          price: true,
          pricePeriod: true,
          status: true,
          verificationTier: true,
          availableFrom: true,
          updatedAt: true,
        },
      },
    },
    orderBy: { updatedAt: 'desc' },
  });
}

function loadSourceListings(listingIds: string[], propertyIds: string[]) {
  return prisma.listing.findMany({
    where: {
      OR: [
        { id: { in: listingIds } },
        { propertyId: { in: propertyIds } },
      ],
    },
    select: {
      id: true,
      propertyId: true,
      title: true,
      address: true,
      listingType: true,
      propertyType: true,
      price: true,
      pricePeriod: true,
      status: true,
      verificationTier: true,
      availableFrom: true,
      updatedAt: true,
    },
    orderBy: { updatedAt: 'desc' },
  });
}

function toNumber(value: unknown): number {
  return typeof value === 'number'
    ? value
    : typeof value === 'string'
      ? Number(value) || 0
      : 0;
}

function normaliseListingState(
  marketing: MarketingRecord | null,
  estate: PortfolioEstate,
): AgentListingState {
  if (marketing) {
    const status = marketing.status.toLowerCase();
    const approval = marketing.approvalStatus.toLowerCase();
    if (approval === 'pending' || status === 'pending_review' || status === 'pending_approval') {
      return 'pending_review';
    }
    if (status === 'published' || status === 'active') return 'live';
    if (status === 'paused') return 'paused';
    if (status === 'expired') return 'expired';
    if (['withdrawn', 'unpublished', 'closed', 'suspended', 'unavailable'].includes(status)) {
      return 'unavailable';
    }
    if (status === 'draft') return 'draft';
  }

  const sourceStatus = estate.status.toLowerCase();
  if (sourceStatus === 'active' || sourceStatus === 'published' || sourceStatus === 'available') {
    return 'live';
  }
  if (sourceStatus === 'draft') return 'draft';
  if (sourceStatus === 'expired') return 'expired';
  if (['suspended', 'unavailable', 'deleted', 'revoked'].includes(sourceStatus)) {
    return 'unavailable';
  }
  return estate.listingType || estate.activeListingCount > 0 ? 'draft' : 'not_listed';
}

function pickMarketingListing(records: MarketingRecord[]): MarketingRecord | null {
  const rank = (status: string): number => {
    const normalized = status.toLowerCase();
    if (normalized === 'published' || normalized === 'active') return 0;
    if (normalized === 'pending_review' || normalized === 'pending_approval') return 1;
    if (normalized === 'draft') return 2;
    if (normalized === 'paused') return 3;
    return 4;
  };

  return [...records].sort((left, right) => {
    const rankDifference = rank(left.status) - rank(right.status);
    if (rankDifference !== 0) return rankDifference;
    return right.updatedAt.getTime() - left.updatedAt.getTime();
  })[0] ?? null;
}

function listingIdsForEstate(
  estate: PortfolioEstate,
  marketing: MarketingRecord | null,
  sourceListings: SourceListing[],
): string[] {
  if (estate.kind === 'listing') return [estate.id];
  const ids = sourceListings
    .filter((listing) => listing.propertyId === estate.id)
    .map((listing) => listing.id);
  if (marketing && !ids.includes(marketing.sourceListingId)) {
    ids.push(marketing.sourceListingId);
  }
  return ids;
}

function canEditMarketing(estate: PortfolioEstate): boolean {
  return estate.capabilities.includes('edit_listings') || estate.capabilities.includes('add_listings');
}

function canPublishMarketing(estate: PortfolioEstate): boolean {
  return estate.capabilities.includes('publish_listings');
}

function assignmentTypeFor(estate: PortfolioEstate): 'direct' | 'cobrokered' {
  return estate.mandateType === 'direct' || estate.mandateType === 'exclusive'
    ? 'direct'
    : 'cobrokered';
}

export async function loadAgentListingWorkspace(
  agent: { id: string; email?: string | null },
): Promise<AgentListingWorkspace> {
  const estates = await loadAgentPortfolio(agent.id);
  const propertyIds = estates.filter((estate) => estate.kind === 'property').map((estate) => estate.id);
  const listingIds = estates.filter((estate) => estate.kind === 'listing').map((estate) => estate.id);

  const [marketingListings, sourceListings, pendingInvites] = await Promise.all([
    loadMarketingListings(agent.id),
    loadSourceListings(listingIds, propertyIds),
    prisma.agentInvite.findMany({
      where: {
        status: 'pending',
        OR: [
          { agentId: agent.id },
          ...(agent.email ? [{ agentId: null, email: agent.email }] : []),
        ],
      },
      include: {
        sender: { select: { id: true, fullName: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
  ]);

  const marketingBySource = new Map<string, MarketingRecord[]>();
  for (const marketing of marketingListings) {
    const records = marketingBySource.get(marketing.sourceListingId) ?? [];
    records.push(marketing);
    marketingBySource.set(marketing.sourceListingId, records);
  }

  const listingsByProperty = new Map<string, SourceListing[]>();
  for (const listing of sourceListings) {
    if (!listing.propertyId) continue;
    const records = listingsByProperty.get(listing.propertyId) ?? [];
    records.push(listing);
    listingsByProperty.set(listing.propertyId, records);
  }

  const allListingIds = Array.from(new Set(sourceListings.map((listing) => listing.id)));
  const [leadCounts, inspectionCounts] = allListingIds.length > 0
    ? await Promise.all([
        prisma.agentLead.groupBy({
          by: ['listingId'],
          where: { agentId: agent.id, listingId: { in: allListingIds } },
          _count: { _all: true },
        }),
        prisma.inspectionBooking.groupBy({
          by: ['listingId'],
          where: {
            listingId: { in: allListingIds },
            status: { in: ['pending', 'confirmed', 'requested'] },
          },
          _count: { _all: true },
        }),
      ])
    : [[], []];

  const leadCountByListing = new Map(
    leadCounts
      .filter((count) => count.listingId)
      .map((count) => [count.listingId as string, count._count._all]),
  );
  const inspectionCountByListing = new Map(
    inspectionCounts.map((count) => [count.listingId, count._count._all]),
  );

  const rows: AgentListingWorkspaceRow[] = estates.map((estate) => {
    const estateMarketing = estate.kind === 'listing'
      ? marketingBySource.get(estate.id) ?? []
      : sourceListings
          .filter((listing) => listing.propertyId === estate.id)
          .flatMap((listing) => marketingBySource.get(listing.id) ?? []);
    const marketing = pickMarketingListing(estateMarketing);
    const relatedListings = estate.kind === 'listing'
      ? sourceListings.filter((listing) => listing.id === estate.id)
      : listingsByProperty.get(estate.id) ?? [];
    const relevantListingIds = listingIdsForEstate(estate, marketing, sourceListings);
    const primarySource = marketing?.sourceListing
      ?? relatedListings.find((listing) => listing.id === marketing?.sourceListingId)
      ?? relatedListings[0]
      ?? null;
    const listingState = normaliseListingState(marketing, estate);
    const inquiryCount = relevantListingIds.reduce(
      (total, id) => total + (leadCountByListing.get(id) ?? 0),
      0,
    );
    const pendingInspectionCount = relevantListingIds.reduce(
      (total, id) => total + (inspectionCountByListing.get(id) ?? 0),
      0,
    );
    const canCreateListing = estate.capabilities.includes('add_listings');
    const canEditListing = canEditMarketing(estate);
    const verificationStatus = primarySource?.verificationTier ?? estate.verificationStatus;
    const attentionReasons: string[] = [];

    if (!marketing && canCreateListing) {
      attentionReasons.push('Create a marketplace advert');
    }
    if (marketing?.approvalStatus === 'pending') attentionReasons.push('Listing is awaiting review');
    if (['not_started', 'pending', 'submitted', 'documents_required', 'rejected'].includes(verificationStatus)) {
      attentionReasons.push('Verification documents need attention');
    }
    if (['paused', 'unavailable', 'expired'].includes(listingState)) {
      attentionReasons.push('Listing is not currently live');
    }
    if (estate.mandateEffectiveUntil) {
      const expiresIn = new Date(estate.mandateEffectiveUntil).getTime() - Date.now();
      if (expiresIn > 0 && expiresIn <= 14 * 24 * 60 * 60 * 1000) {
        attentionReasons.push('Mandate expires within 14 days');
      }
    }

    return {
      id: estate.id,
      estateId: estate.id,
      sourceListingId: primarySource?.id ?? null,
      marketingListingId: marketing?.id ?? null,
      marketingCount: estateMarketing.length,
      assignmentId: null,
      assignmentType: assignmentTypeFor(estate),
      assignmentStatus: estate.mandateStatus,
      assignmentExpiresAt: estate.mandateEffectiveUntil,
      title: estate.name,
      address: estate.address,
      area: estate.area,
      state: estate.state,
      propertyType: estate.category,
      listingType: estate.listingType ?? primarySource?.listingType ?? null,
      price: toNumber(marketing?.price ?? primarySource?.price ?? 0),
      pricePeriod: marketing?.pricePeriod ?? primarySource?.pricePeriod ?? null,
      coverImage: estate.coverImage,
      listingStatus: listingState,
      sourceStatus: primarySource?.status ?? estate.status,
      marketingStatus: marketing?.status ?? null,
      approvalStatus: marketing?.approvalStatus ?? null,
      verificationStatus,
      ownerName: estate.owner?.fullName ?? null,
      ownerEmail: estate.owner?.email ?? null,
      inquiryCount,
      pendingInspectionCount,
      unitCount: estate.unitCount,
      vacantUnitCount: estate.vacantUnitCount,
      activeListingCount: estate.activeListingCount,
      updatedAt: marketing?.updatedAt.toISOString()
        ?? primarySource?.updatedAt.toISOString()
        ?? estate.updatedAt,
      capabilities: estate.capabilities,
      canEditListing,
      canPublishListing: canPublishMarketing(estate),
      canManageMedia: estate.capabilities.includes('manage_documents'),
      canManageAvailability: estate.capabilities.includes('manage_units'),
      canViewInquiries: estate.capabilities.includes('view_inquiries'),
      canManageInspections: estate.capabilities.includes('manage_inspections'),
      canViewDocuments: estate.capabilities.includes('view_documents'),
      canCreateListing,
      attentionReasons,
      workspaceHref: `/dashboard/agent/properties/${estate.id}/overview`,
    };
  });

  const attentionItems: AgentAttentionItem[] = pendingInvites.map((invite) => ({
    id: `invite-${invite.id}`,
    title: 'Review a new assignment',
    description: `${invite.sender?.fullName || 'A landlord'} has invited you to manage a property. Review the mandate before accepting.`,
    actionLabel: 'Review assignment',
    href: '/dashboard/agent/invites',
    tone: 'info',
  }));

  for (const row of rows) {
    if (row.attentionReasons.includes('Listing is awaiting review')) {
      attentionItems.push({
        id: `review-${row.id}`,
        title: 'Listing awaiting review',
        description: `${row.title} needs review before it can be published.`,
        actionLabel: 'Open listing',
        href: `/dashboard/agent/properties/${row.estateId}/listings`,
        tone: 'warning',
      });
    }
    if (row.attentionReasons.includes('Verification documents need attention')) {
      attentionItems.push({
        id: `documents-${row.id}`,
        title: 'Complete verification documents',
        description: `${row.title} has outstanding verification requirements.`,
        actionLabel: 'View documents',
        href: `/dashboard/agent/properties/${row.estateId}/documents`,
        tone: 'danger',
      });
    }
    if (row.attentionReasons.includes('Listing is not currently live')) {
      attentionItems.push({
        id: `availability-${row.id}`,
        title: 'Restore listing availability',
        description: `${row.title} is not currently visible on the marketplace.`,
        actionLabel: 'Manage listing',
        href: `/dashboard/agent/properties/${row.estateId}/listings`,
        tone: 'warning',
      });
    }
    if (!row.marketingListingId && row.canCreateListing) {
      attentionItems.push({
        id: `create-${row.id}`,
        title: 'Create a marketplace advert',
        description: `${row.title} is assigned but has no marketplace listing yet.`,
        actionLabel: 'Create listing',
        href: row.sourceListingId
          ? `/dashboard/agent/listings/new?sourceListingId=${encodeURIComponent(row.sourceListingId)}`
          : `/dashboard/agent/listings/new?sourceListingId=${encodeURIComponent(row.estateId)}`,
        tone: 'info',
      });
    }
    if (row.attentionReasons.includes('Mandate expires within 14 days')) {
      attentionItems.push({
        id: `mandate-${row.id}`,
        title: 'Mandate expires soon',
        description: `${row.title} is close to the end of its assignment window.`,
        actionLabel: 'Review mandate',
        href: `/dashboard/agent/properties/${row.estateId}/mandate`,
        tone: 'warning',
      });
    }
  }

  return {
    rows,
    attentionItems,
  };
}
