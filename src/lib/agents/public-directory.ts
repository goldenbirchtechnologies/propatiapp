import type { AgentLicenseBoard, AgentTier, Prisma } from "@prisma/client";

import {
  DIRECTORY_CLASSIFICATIONS,
  DIRECTORY_EXPERIENCE_RANGES,
  DIRECTORY_SERVICE_OPTIONS,
  DIRECTORY_SPECIALIZATION_OPTIONS,
  classificationFor,
  experienceMatches,
  isNigerianState,
  type DirectoryClassification,
  type DirectoryExperienceRange,
  type DirectoryRatingFilter,
  type DirectorySort,
} from "@/lib/agents/directory-options";
import { normalizeAgentOnboardingDetails } from "@/lib/onboarding/agent-details";
import { prisma } from "@/lib/prisma";

/**
 * Public agent directory.
 *
 * This module is the only place that knows which agent columns may reach an
 * unauthenticated visitor. It only selects business profile facts, approved
 * credentials, verified reviews and active listing summaries. Identity numbers,
 * bank details, private addresses and reviewer identities never enter the
 * public payload.
 */

export const AGENT_BOARDS = ["LASRERA", "ESVARBON", "NIESV", "EAR"] as const;

export const DEFAULT_LIMIT = 12;
export const MAX_LIMIT = 50;
export const MAX_TERRITORY_FACETS = 16;
const MAX_DIRECTORY_SCAN = 2000;

export type PublicCredential = {
  board: AgentLicenseBoard;
  licenseType: string;
  issuingBody: string;
  registrationReference: string | null;
  validUntil: string | null;
  lastVerifiedAt: string | null;
};

export type PublicAgent = {
  id: string;
  name: string;
  professionalTitle: string;
  isAgency: boolean;
  agencyName: string | null;
  classification: DirectoryClassification;
  avatarUrl: string | null;
  bio: string | null;
  tier: AgentTier;
  locations: string[];
  states: string[];
  cities: string[];
  yearsExperience: number | null;
  experienceRange: DirectoryExperienceRange | null;
  primaryExpertise: string | null;
  services: string[];
  specializations: string[];
  focusAreas: string[];
  credentials: PublicCredential[];
  credentialStatus: "verified" | "pending" | "none";
  lastVerifiedAt: string | null;
  rating: number | null;
  reviewCount: number;
  listingCount: number;
  completedMandates: number;
};

export type PublicAgentReview = {
  id: string;
  rating: number;
  comment: string | null;
  verifiedAt: string | null;
  createdAt: string;
};

export type PublicAgentListing = {
  id: string;
  title: string;
  price: number;
  pricePeriod: string | null;
  listingType: string;
  propertyType: string | null;
  area: string;
  city: string | null;
  state: string;
  coverImageUrl: string | null;
};

export type PublicAgentProfile = PublicAgent & {
  languages: string[];
  clientCategory: string | null;
  marketSegment: string | null;
  reviews: PublicAgentReview[];
  listings: PublicAgentListing[];
};

export type AgentDirectoryQuery = {
  q?: string;
  board?: AgentLicenseBoard;
  territory?: string;
  classification?: DirectoryClassification;
  experience?: DirectoryExperienceRange;
  specialization?: string;
  service?: string;
  rating?: DirectoryRatingFilter;
  sort?: DirectorySort;
  page?: number;
  limit?: number;
};

export type AgentDirectoryResult = {
  data: PublicAgent[];
  total: number;
  page: number;
  limit: number;
};

export type DirectoryFacet = {
  value: string;
  count: number;
};

export type AgentDirectoryFacets = {
  listedAgents: number;
  credentialRecords: number;
  boards: { value: AgentLicenseBoard; count: number }[];
  territories: DirectoryFacet[];
  states: DirectoryFacet[];
  cities: DirectoryFacet[];
  classifications: { value: DirectoryClassification; count: number }[];
  experience: { value: DirectoryExperienceRange; count: number }[];
  specializations: DirectoryFacet[];
  services: DirectoryFacet[];
  suggestions: string[];
};

function asStringArray(value: Prisma.JsonValue | null | undefined): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (entry): entry is string =>
        typeof entry === "string" && entry.trim().length > 0,
    )
    .map((entry) => entry.trim());
}

function unique(values: string[]): string[] {
  return Array.from(new Set(values.filter(Boolean)));
}

function isExperienceRange(
  value: string | undefined,
): value is DirectoryExperienceRange {
  return DIRECTORY_EXPERIENCE_RANGES.some((option) => option.value === value);
}

function futureCredentialWhere(now: Date): Prisma.AgentLicenseWhereInput {
  return {
    status: "approved",
    OR: [{ validUntil: null }, { validUntil: { gt: now } }],
  };
}

/**
 * A listed directory agent is a live, platform-approved agent account. The
 * public verified badge is added separately only when an approved, unexpired
 * professional credential exists.
 */
function publicAgentWhere(
  now: Date,
  board?: AgentLicenseBoard,
): Prisma.UserWhereInput {
  return {
    role: "agent",
    isActive: true,
    isBanned: false,
    agentApproved: true,
    ...(board
      ? {
          licenses: {
            some: {
              ...futureCredentialWhere(now),
              board,
            },
          },
        }
      : {}),
  };
}

const PUBLIC_AGENT_SELECT = {
  id: true,
  fullName: true,
  avatarUrl: true,
  agentBio: true,
  agentTier: true,
  agentAreas: true,
  agentOnboardingProfile: {
    select: {
      legalName: true,
      isAgency: true,
      agencyName: true,
      operationalTerritories: true,
      focusAreas: true,
      services: true,
      onboardingDetails: true,
    },
  },
  licenses: {
    select: {
      board: true,
      licenseType: true,
      issuingBody: true,
      registrationNo: true,
      validUntil: true,
      reviewedAt: true,
      referenceId: true,
      status: true,
    },
  },
  reviewsReceived: {
    where: { status: "verified" },
    select: { rating: true },
  },
  _count: {
    select: {
      managedListings: { where: { status: "active" } },
      agentAgreements: { where: { status: "fully_signed" } },
    },
  },
} satisfies Prisma.UserSelect;

type PublicAgentRow = Prisma.UserGetPayload<{
  select: typeof PUBLIC_AGENT_SELECT;
}>;

function normalizeDate(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

function toPublicAgent(row: PublicAgentRow, now: Date): PublicAgent {
  const profile = row.agentOnboardingProfile;
  const details = normalizeAgentOnboardingDetails(profile?.onboardingDetails);
  const territories = unique([
    ...asStringArray(profile?.operationalTerritories),
    ...asStringArray(row.agentAreas),
    details.operating.stateName,
    details.operating.city,
  ]);

  const credentials = row.licenses
    .filter(
      (license) =>
        license.status === "approved" &&
        (!license.validUntil || license.validUntil > now),
    )
    .map<PublicCredential>((license) => ({
      board: license.board,
      licenseType: license.licenseType,
      issuingBody: license.issuingBody,
      registrationReference:
        license.registrationNo?.trim() || license.referenceId?.trim() || null,
      validUntil: normalizeDate(license.validUntil),
      lastVerifiedAt: normalizeDate(license.reviewedAt),
    }))
    .sort((a, b) => a.board.localeCompare(b.board));

  const ratings = row.reviewsReceived.map((review) => review.rating);
  const rating = ratings.length
    ? Math.round(
        (ratings.reduce((sum, value) => sum + value, 0) / ratings.length) * 10,
      ) / 10
    : null;

  const yearsExperience =
    typeof details.profile.yearsExperience === "number"
      ? details.profile.yearsExperience
      : null;
  const storedExperienceRange = isExperienceRange(
    details.services.experienceRange,
  )
    ? details.services.experienceRange
    : null;

  const name =
    details.profile.displayName.trim() ||
    profile?.legalName?.trim() ||
    row.fullName.trim();
  const isAgency = profile?.isAgency ?? false;
  const agentType = details.business.agentType ?? null;
  const services = unique([
    ...details.services.services,
    ...asStringArray(profile?.services),
  ]);
  const specializations = unique(details.services.specializations);
  const focusAreas = unique([
    ...details.operating.focusAreas,
    ...asStringArray(profile?.focusAreas),
  ]);

  const states = territories.filter(isNigerianState);
  const cities = territories.filter((location) => !isNigerianState(location));
  const lastVerifiedAt =
    credentials
      .map((credential) => credential.lastVerifiedAt)
      .filter((value): value is string => Boolean(value))
      .sort()
      .at(-1) ?? null;

  return {
    id: row.id,
    name,
    professionalTitle:
      details.profile.professionalTitle.trim() ||
      (isAgency ? "Real estate agency" : "Real estate professional"),
    isAgency,
    agencyName:
      profile?.agencyName?.trim() ||
      details.business.tradingName.trim() ||
      details.business.brokerageName.trim() ||
      null,
    classification: classificationFor({ isAgency, agentType }),
    avatarUrl: row.avatarUrl,
    bio: row.agentBio?.trim() || details.profile.biography.trim() || null,
    tier: row.agentTier,
    locations: territories,
    states,
    cities,
    yearsExperience,
    experienceRange: storedExperienceRange,
    primaryExpertise: details.services.primaryExpertise.trim() || null,
    services,
    specializations,
    focusAreas,
    credentials,
    credentialStatus:
      credentials.length > 0
        ? "verified"
        : row.licenses.some((license) => license.status === "under_review")
          ? "pending"
          : "none",
    lastVerifiedAt,
    rating,
    reviewCount: ratings.length,
    listingCount: row._count.managedListings,
    completedMandates: row._count.agentAgreements,
  };
}

function containsText(values: string[], query: string): boolean {
  const needle = query.toLowerCase();
  return values.some((value) => value.toLowerCase().includes(needle));
}

function matchesAgent(agent: PublicAgent, query: AgentDirectoryQuery): boolean {
  if (query.q) {
    const searchable = [
      agent.name,
      agent.professionalTitle,
      agent.agencyName ?? "",
      agent.bio ?? "",
      ...agent.locations,
      ...agent.services,
      ...agent.specializations,
      ...agent.focusAreas,
    ];
    if (!containsText(searchable, query.q.trim())) return false;
  }

  if (
    query.board &&
    !agent.credentials.some((credential) => credential.board === query.board)
  ) {
    return false;
  }

  if (query.territory) {
    const territory = query.territory.trim().toLowerCase();
    if (
      !agent.locations.some((location) => location.toLowerCase() === territory)
    )
      return false;
  }

  if (query.classification && agent.classification !== query.classification)
    return false;

  if (
    query.experience &&
    !experienceMatches(
      query.experience,
      agent.yearsExperience,
      agent.experienceRange,
    )
  ) {
    return false;
  }

  if (
    query.specialization &&
    !agent.specializations.includes(query.specialization)
  )
    return false;
  if (query.service && !agent.services.includes(query.service)) return false;

  if (query.rating === "reviewed" && agent.reviewCount === 0) return false;
  if (query.rating === "4" && (agent.rating === null || agent.rating < 4))
    return false;
  if (query.rating === "3" && (agent.rating === null || agent.rating < 3))
    return false;

  return true;
}

function compareAgents(
  a: PublicAgent,
  b: PublicAgent,
  sort: DirectorySort,
): number {
  if (sort === "experience") {
    return (
      (b.yearsExperience ?? -1) - (a.yearsExperience ?? -1) ||
      a.name.localeCompare(b.name)
    );
  }
  if (sort === "rating") {
    return (
      (b.rating ?? -1) - (a.rating ?? -1) ||
      b.reviewCount - a.reviewCount ||
      a.name.localeCompare(b.name)
    );
  }
  if (sort === "listings") {
    return b.listingCount - a.listingCount || a.name.localeCompare(b.name);
  }
  return a.name.localeCompare(b.name);
}

async function fetchDirectoryAgents(
  board?: AgentLicenseBoard,
): Promise<PublicAgent[]> {
  const now = new Date();
  const rows = await prisma.user.findMany({
    where: publicAgentWhere(now, board),
    select: PUBLIC_AGENT_SELECT,
    orderBy: { fullName: "asc" },
    take: MAX_DIRECTORY_SCAN,
  });
  return rows.map((row) => toPublicAgent(row, now));
}

export async function listPublicAgents(
  query: AgentDirectoryQuery = {},
): Promise<AgentDirectoryResult> {
  const page = Math.max(1, Math.floor(query.page ?? 1));
  const limit = Math.min(
    MAX_LIMIT,
    Math.max(1, Math.floor(query.limit ?? DEFAULT_LIMIT)),
  );
  const agents = (await fetchDirectoryAgents(query.board)).filter((agent) =>
    matchesAgent(agent, query),
  );
  const sort = query.sort ?? "experience";
  agents.sort((a, b) => compareAgents(a, b, sort));

  return {
    data: agents.slice((page - 1) * limit, page * limit),
    total: agents.length,
    page,
    limit,
  };
}

export async function countVerifiedPublicAgents(): Promise<number> {
  const now = new Date();
  return prisma.user.count({
    where: {
      ...publicAgentWhere(now),
      licenses: {
        some: futureCredentialWhere(now),
      },
    },
  });
}

function addFacet(map: Map<string, number>, value: string) {
  map.set(value, (map.get(value) ?? 0) + 1);
}

function facetsFromMap(
  map: Map<string, number>,
  limit = Number.POSITIVE_INFINITY,
): DirectoryFacet[] {
  return Array.from(map, ([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value))
    .slice(0, limit);
}

export async function getAgentDirectoryFacets(): Promise<AgentDirectoryFacets> {
  const agents = await fetchDirectoryAgents();
  const boardCounts = new Map<AgentLicenseBoard, number>(
    AGENT_BOARDS.map((board) => [board, 0]),
  );
  const territoryCounts = new Map<string, number>();
  const stateCounts = new Map<string, number>();
  const cityCounts = new Map<string, number>();
  const classificationCounts = new Map<DirectoryClassification, number>(
    DIRECTORY_CLASSIFICATIONS.map((option) => [option.value, 0]),
  );
  const experienceCounts = new Map<DirectoryExperienceRange, number>(
    DIRECTORY_EXPERIENCE_RANGES.map((option) => [option.value, 0]),
  );
  const specializationCounts = new Map<string, number>();
  const serviceCounts = new Map<string, number>();
  const suggestionSet = new Set<string>();

  for (const agent of agents) {
    suggestionSet.add(agent.name);
    if (agent.agencyName) suggestionSet.add(agent.agencyName);
    agent.locations.forEach((location) => suggestionSet.add(location));

    for (const credential of agent.credentials) {
      boardCounts.set(
        credential.board,
        (boardCounts.get(credential.board) ?? 0) + 1,
      );
    }
    for (const location of unique(agent.locations))
      addFacet(territoryCounts, location);
    for (const state of unique(agent.states)) addFacet(stateCounts, state);
    for (const city of unique(agent.cities)) addFacet(cityCounts, city);
    addFacet(classificationCounts as Map<string, number>, agent.classification);

    for (const range of DIRECTORY_EXPERIENCE_RANGES) {
      if (
        experienceMatches(
          range.value,
          agent.yearsExperience,
          agent.experienceRange,
        )
      ) {
        addFacet(experienceCounts as Map<string, number>, range.value);
      }
    }

    for (const specialization of agent.specializations) {
      if (
        (DIRECTORY_SPECIALIZATION_OPTIONS as readonly string[]).includes(
          specialization,
        )
      ) {
        addFacet(specializationCounts, specialization);
      }
    }
    for (const service of agent.services) {
      if ((DIRECTORY_SERVICE_OPTIONS as readonly string[]).includes(service)) {
        addFacet(serviceCounts, service);
      }
    }
  }

  return {
    listedAgents: agents.length,
    credentialRecords: Array.from(boardCounts.values()).reduce(
      (sum, count) => sum + count,
      0,
    ),
    boards: AGENT_BOARDS.map((value) => ({
      value,
      count: boardCounts.get(value) ?? 0,
    })),
    territories: facetsFromMap(territoryCounts, MAX_TERRITORY_FACETS),
    states: facetsFromMap(stateCounts),
    cities: facetsFromMap(cityCounts),
    classifications: DIRECTORY_CLASSIFICATIONS.map((option) => ({
      value: option.value,
      count: classificationCounts.get(option.value) ?? 0,
    })),
    experience: DIRECTORY_EXPERIENCE_RANGES.map((option) => ({
      value: option.value,
      count: experienceCounts.get(option.value) ?? 0,
    })),
    specializations: facetsFromMap(specializationCounts),
    services: facetsFromMap(serviceCounts),
    suggestions: Array.from(suggestionSet).sort((a, b) => a.localeCompare(b)),
  };
}

const PUBLIC_PROFILE_SELECT = {
  ...PUBLIC_AGENT_SELECT,
  reviewsReceived: {
    where: { status: "verified" },
    select: {
      id: true,
      rating: true,
      comment: true,
      verifiedAt: true,
      createdAt: true,
    },
    orderBy: { verifiedAt: "desc" },
    take: 8,
  },
  managedListings: {
    where: { status: "active" },
    select: {
      id: true,
      title: true,
      price: true,
      pricePeriod: true,
      listingType: true,
      propertyType: true,
      area: true,
      city: true,
      state: true,
      images: {
        select: { url: true, isCover: true, sortOrder: true },
        orderBy: [{ isCover: "desc" }, { sortOrder: "asc" }],
        take: 1,
      },
    },
    orderBy: { createdAt: "desc" },
    take: 6,
  },
} satisfies Prisma.UserSelect;

type PublicProfileRow = Prisma.UserGetPayload<{
  select: typeof PUBLIC_PROFILE_SELECT;
}>;

export async function getPublicAgentProfile(
  id: string,
): Promise<PublicAgentProfile | null> {
  const now = new Date();
  const row = (await prisma.user.findFirst({
    where: { ...publicAgentWhere(now), id },
    select: PUBLIC_PROFILE_SELECT,
  })) as PublicProfileRow | null;

  if (!row) return null;

  const agent = toPublicAgent(row, now);
  const details = normalizeAgentOnboardingDetails(
    row.agentOnboardingProfile?.onboardingDetails,
  );

  return {
    ...agent,
    languages: details.profile.languages,
    clientCategory: details.services.clientCategory ?? null,
    marketSegment: details.services.marketSegment ?? null,
    reviews: row.reviewsReceived.map((review) => ({
      id: review.id,
      rating: review.rating,
      comment: review.comment?.trim() || null,
      verifiedAt: normalizeDate(review.verifiedAt),
      createdAt: review.createdAt.toISOString(),
    })),
    listings: row.managedListings.map((listing) => ({
      id: listing.id,
      title: listing.title,
      price: Number(listing.price),
      pricePeriod: listing.pricePeriod,
      listingType: listing.listingType,
      propertyType: listing.propertyType,
      area: listing.area,
      city: listing.city,
      state: listing.state,
      coverImageUrl: listing.images[0]?.url ?? null,
    })),
  };
}
