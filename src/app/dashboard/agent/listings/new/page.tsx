import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  Check,
  ChevronRight,
  Clock3,
  ShieldCheck,
  Sparkles,
  Unlock,
} from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { AGENT_NAVIGATION } from '@/lib/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import {
  isActiveMarketingListingStatus,
  isEligiblePropertySourceStatus,
} from '@/lib/agent-listing-eligibility';
import { canCreateMarketplaceListing } from '@/lib/agent-permissions';
import AgentMarketingListingForm, {
  type EligibleProperty,
} from './AgentMarketingListingForm';

type StageState = 'complete' | 'current' | 'unavailable';

type WorkflowStage = {
  label: string;
  description: string;
  state: StageState;
};

function jsonStrings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function listingStatusLabel(status: string) {
  return status
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function workflowStage(stage: WorkflowStage, index: number) {
  const stateLabel =
    stage.state === 'complete'
      ? 'Completed'
      : stage.state === 'current'
        ? 'Current step'
        : 'Unavailable';
  const stateTone =
    stage.state === 'complete'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-200'
      : stage.state === 'current'
        ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-200'
        : 'border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400';
  const markerTone =
    stage.state === 'complete'
      ? 'bg-emerald-700 text-white'
      : stage.state === 'current'
        ? 'bg-amber-500 text-white'
        : 'bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400';

  return (
    <li key={stage.label} className="flex min-w-0 gap-3">
      <span
        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${markerTone}`}
        aria-hidden="true"
      >
        {stage.state === 'complete' ? (
          <Check className="h-3.5 w-3.5" />
        ) : stage.state === 'current' ? (
          <Clock3 className="h-3.5 w-3.5" />
        ) : (
          index + 1
        )}
      </span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-semibold text-zinc-900 dark:text-white">
            {stage.label}
          </p>
          <span
            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${stateTone}`}
          >
            {stateLabel}
          </span>
        </div>
        <p className="mt-1 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
          {stage.description}
        </p>
      </div>
    </li>
  );
}

function GettingStarted() {
  return (
    <aside className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
          <Sparkles className="h-4 w-4" />
        </span>
        <div>
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">
            Getting started
          </h2>
          <p className="mt-1 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
            Three steps must be complete before a marketplace advert can go live.
          </p>
        </div>
      </div>

      <ol className="mt-4 divide-y divide-zinc-100 dark:divide-zinc-800">
        {[
          'Receive a property assignment.',
          'Have listing-creation permission enabled.',
          'Complete property marketing details and publish.',
        ].map((requirement, index) => (
          <li key={requirement} className="flex gap-3 py-3 first:pt-0 last:pb-0">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 text-[11px] font-semibold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
              {index + 1}
            </span>
            <span className="pt-0.5 text-sm leading-5 text-zinc-700 dark:text-zinc-300">
              {requirement}
            </span>
          </li>
        ))}
      </ol>

      <div className="mt-4 flex gap-2.5 rounded-lg bg-zinc-50 p-3 text-xs leading-5 text-zinc-700 dark:bg-zinc-950/60 dark:text-zinc-300">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
        <p>
          Unassigned landlord properties are not accessible to agents. Assignment
          permissions and availability are checked again when you submit.
        </p>
      </div>
    </aside>
  );
}

export default async function NewAgentListingPage({
  searchParams,
}: {
  searchParams: Promise<{ sourceListingId?: string }>;
}) {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));

  const now = new Date();
  const activeWindow = {
    status: 'active',
    OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: now } }],
    AND: [{ OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: now } }] }],
  };
  const [assignments, propertyAssignments] = await Promise.all([
    prisma.agentAssignment.findMany({
      where: { agentId: user.id, ...activeWindow },
      include: {
        listing: {
          include: {
            owner: { select: { fullName: true, email: true } },
            images: {
              where: { isCover: true },
              take: 1,
              select: { url: true },
            },
            units: {
              select: {
                id: true,
                buildingName: true,
                unitNumber: true,
                rent: true,
                occupancy: true,
                status: true,
              },
              orderBy: { unitNumber: 'asc' },
            },
            marketingListings: {
              select: {
                id: true,
                status: true,
                approvalStatus: true,
                unitIds: true,
                updatedAt: true,
              },
              orderBy: { updatedAt: 'desc' },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.agentPropertyAssignment.findMany({
      where: { agentId: user.id, ...activeWindow },
      include: {
        property: {
          include: {
            owner: { select: { fullName: true, email: true } },
            photos: { where: { isCover: true }, take: 1, select: { url: true } },
            listings: {
              include: {
                images: { where: { isCover: true }, take: 1, select: { url: true } },
                units: {
                  select: {
                    id: true,
                    buildingName: true,
                    unitNumber: true,
                    rent: true,
                    occupancy: true,
                    status: true,
                  },
                  orderBy: { unitNumber: 'asc' },
                },
                marketingListings: {
                  select: {
                    id: true,
                    status: true,
                    approvalStatus: true,
                    unitIds: true,
                    updatedAt: true,
                  },
                  orderBy: { updatedAt: 'desc' },
                },
              },
            },
            spaces: {
              include: {
                listings: {
                  include: {
                    images: { where: { isCover: true }, take: 1, select: { url: true } },
                    units: {
                      select: {
                        id: true,
                        buildingName: true,
                        unitNumber: true,
                        rent: true,
                        occupancy: true,
                        status: true,
                      },
                      orderBy: { unitNumber: 'asc' },
                    },
                    marketingListings: {
                      select: {
                        id: true,
                        status: true,
                        approvalStatus: true,
                        unitIds: true,
                        updatedAt: true,
                      },
                      orderBy: { updatedAt: 'desc' },
                    },
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const permissionAssignments = assignments.filter((assignment) =>
    canCreateMarketplaceListing(assignment.permissions),
  );
  const permissionPropertyAssignments = propertyAssignments.filter((assignment) =>
    canCreateMarketplaceListing(assignment.permissions),
  );

  const listingProperties: EligibleProperty[] = permissionAssignments.flatMap((assignment) => {
    const sourceStatus = String(assignment.listing.status).toLowerCase();
    if (!isEligiblePropertySourceStatus(sourceStatus)) return [];

    const assignedUnitIds = jsonStrings(assignment.unitIds);
    const scopedUnits =
      assignment.scope === 'all'
        ? assignment.listing.units
        : assignment.listing.units.filter((unit) => assignedUnitIds.includes(unit.id));
    const vacantUnits = scopedUnits.filter(
      (unit) =>
        unit.occupancy === 'VACANT' && unit.status.toLowerCase() === 'available',
    );
    const activeListings = assignment.listing.marketingListings.filter((listing) =>
      isActiveMarketingListingStatus(listing.status),
    );
    const propertyWideConflict = activeListings.some(
      (listing) => jsonStrings(listing.unitIds).length === 0,
    );
    const blockedUnitIds = new Set(
      activeListings.flatMap((listing) => jsonStrings(listing.unitIds)),
    );
    const creatableUnitIds =
      scopedUnits.length === 0
        ? []
        : vacantUnits
            .filter((unit) => !blockedUnitIds.has(unit.id))
            .map((unit) => unit.id);
    const canCreateListing =
      !propertyWideConflict &&
      (scopedUnits.length === 0 ? activeListings.length === 0 : creatableUnitIds.length > 0);

    const latestMarketingListing = assignment.listing.marketingListings[0] ?? null;

    return [
      {
        id: assignment.listing.id,
        sourceListingId: assignment.listing.id,
        propertyId: assignment.listing.propertyId,
        title: assignment.listing.title,
        address: assignment.listing.address,
        area: assignment.listing.area,
        state: assignment.listing.state,
        propertyType: assignment.listing.propertyType
          ? listingStatusLabel(assignment.listing.propertyType)
          : 'Property',
        listingType: listingStatusLabel(assignment.listing.listingType),
        price: Number(assignment.listing.price),
        pricePeriod: assignment.listing.pricePeriod,
        coverImage: assignment.listing.images[0]?.url ?? null,
        ownerName:
          assignment.listing.owner.fullName || assignment.listing.owner.email,
        assignmentStatus: assignment.status,
        permissionStatus: 'Granted',
        sourceStatus,
        scopedUnitCount: scopedUnits.length,
        vacantUnitCount: vacantUnits.length,
        creatableUnitIds,
        activeListingIds: activeListings.map((listing) => listing.id),
        existingListing: latestMarketingListing
          ? {
              id: latestMarketingListing.id,
              status: latestMarketingListing.status,
              approvalStatus: latestMarketingListing.approvalStatus,
              isActive: isActiveMarketingListingStatus(latestMarketingListing.status),
            }
          : null,
        units: scopedUnits.map((unit) => ({
          id: unit.id,
          label: `${unit.buildingName ? `${unit.buildingName} · ` : ''}${unit.unitNumber}`,
          rent: Number(unit.rent),
          occupancy: unit.occupancy,
          status: unit.status,
        })),
        canCreateListing,
      },
    ];
  });

  const propertyLevelProperties: EligibleProperty[] = permissionPropertyAssignments.flatMap(
    (assignment) => {
      const property = assignment.property;
      const sourceStatus = String(property.onboardingStatus).toLowerCase();
      if (!isEligiblePropertySourceStatus(sourceStatus) || sourceStatus === 'archived') {
        return [];
      }

      const sourceListings = [
        ...property.listings,
        ...property.spaces.flatMap((space) => space.listings),
      ];
      const sourceListing = sourceListings[0] ?? null;
      const assignedUnitIds = jsonStrings(assignment.unitIds);
      const scopedSpaces =
        assignment.scope === 'all'
          ? property.spaces
          : property.spaces.filter((space) => assignedUnitIds.includes(space.id));
      const marketingRecords = sourceListings.flatMap((listing) => listing.marketingListings);
      const activeListings = marketingRecords.filter((listing) =>
        isActiveMarketingListingStatus(listing.status),
      );
      const propertyWideConflict = activeListings.some(
        (listing) => jsonStrings(listing.unitIds).length === 0,
      );
      const blockedUnitIds = new Set(
        activeListings.flatMap((listing) => jsonStrings(listing.unitIds)),
      );
      const spaceUnits = scopedSpaces.map((space) => ({
        id: space.id,
        label: space.name || space.identifier,
        rent: Number(sourceListing?.price ?? 0),
        occupancy: space.currentTenantId ? 'OCCUPIED' : 'VACANT',
        status: space.operationalStatus === 'available' ? 'AVAILABLE' : space.operationalStatus,
      }));
      const sourceUnits = scopedSpaces.length
        ? []
        : (sourceListing?.units ?? [])
            .filter(
              (unit) =>
                assignment.scope === 'all' ||
                assignedUnitIds.length === 0 ||
                assignedUnitIds.includes(unit.id),
            )
            .map((unit) => ({
              id: unit.id,
              label: `${unit.buildingName ? `${unit.buildingName} · ` : ''}${unit.unitNumber}`,
              rent: Number(unit.rent),
              occupancy: unit.occupancy,
              status: unit.status,
            }));
      const units = spaceUnits.length ? spaceUnits : sourceUnits;
      const creatableUnitIds = units
        .filter(
          (unit) =>
            unit.occupancy === 'VACANT' &&
            unit.status.toLowerCase() === 'available' &&
            !blockedUnitIds.has(unit.id),
        )
        .map((unit) => unit.id);
      const canCreateListing =
        !propertyWideConflict &&
        (units.length === 0 ? activeListings.length === 0 : creatableUnitIds.length > 0);
      const latestMarketingListing = marketingRecords[0] ?? null;

      return [
        {
          id: sourceListing?.id ?? property.id,
          sourceListingId: sourceListing?.id ?? null,
          propertyId: property.id,
          title: property.name,
          address: property.address,
          area: property.city,
          state: property.state,
          propertyType: listingStatusLabel(property.category),
          listingType: listingStatusLabel(sourceListing?.listingType ?? 'rent'),
          price: Number(sourceListing?.price ?? 0),
          pricePeriod: sourceListing?.pricePeriod ?? null,
          coverImage: property.photos[0]?.url ?? sourceListing?.images[0]?.url ?? null,
          ownerName: property.owner.fullName || property.owner.email,
          assignmentStatus: assignment.status,
          permissionStatus: 'Granted',
          sourceStatus,
          scopedUnitCount: units.length,
          vacantUnitCount: units.filter((unit) => unit.occupancy === 'VACANT').length,
          creatableUnitIds,
          activeListingIds: activeListings.map((listing) => listing.id),
          existingListing: latestMarketingListing
            ? {
                id: latestMarketingListing.id,
                status: latestMarketingListing.status,
                approvalStatus: latestMarketingListing.approvalStatus,
                isActive: isActiveMarketingListingStatus(latestMarketingListing.status),
              }
            : null,
          units,
          canCreateListing,
        },
      ];
    },
  );

  const properties = Array.from(
    new Map(
      [...listingProperties, ...propertyLevelProperties].map((property) => [
        property.sourceListingId ?? property.propertyId ?? property.id,
        property,
      ]),
    ).values(),
  );

  const totalAssignments = assignments.length + propertyAssignments.length;
  const permissionCount =
    permissionAssignments.length + permissionPropertyAssignments.length;
  const hasAssignment = totalAssignments > 0;
  const hasPermission = permissionCount > 0;
  const readyPropertyCount = properties.filter(
    (property) => property.canCreateListing,
  ).length;
  const hasPublishedListing = properties.some(
    (property) => property.existingListing?.status === 'published',
  );
  const currentStageIndex = properties.length > 0 ? 2 : hasPermission ? 2 : hasAssignment ? 1 : 0;
  const stages: WorkflowStage[] = [
    {
      label: 'Property assignment',
      description: 'The landlord assigns a property to your agent account.',
      state: hasAssignment ? 'complete' : 'current',
    },
    {
      label: 'Permission approval',
      description: 'Listing-creation permission is explicitly enabled.',
      state: hasPermission ? 'complete' : hasAssignment ? 'current' : 'unavailable',
    },
    {
      label: 'Listing publication',
      description: 'Add marketing details, then create and publish the advert.',
      state:
        properties.length > 0
          ? 'current'
          : hasPermission && hasPublishedListing
            ? 'complete'
            : hasPermission
              ? 'current'
              : 'unavailable',
    },
  ];

  const { sourceListingId } = await searchParams;
  const noEligibleContext = !hasAssignment
    ? 'No active property assignment is linked to your agent account yet.'
    : !hasPermission
      ? `You have ${totalAssignments === 1 ? 'an active assignment' : `${totalAssignments} active assignments`}, but listing-publishing permission has not been enabled.`
      : properties.length === 0
        ? 'Your permitted properties are currently unavailable or already covered by an active marketplace listing.'
        : null;

  return (
    <DashboardShell
      navigation={AGENT_NAVIGATION}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
      hideGlobalSearch
    >
      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-5">
        <header>
          <nav aria-label="Breadcrumb">
            <ol className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
              <li>
                <Link
                  href="/dashboard/agent"
                  className="rounded-sm hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:hover:text-emerald-300"
                >
                  Agent Workspace
                </Link>
              </li>
              <li aria-hidden="true">
                <ChevronRight className="h-3.5 w-3.5" />
              </li>
              <li>
                <Link
                  href="/dashboard/agent/listings"
                  className="rounded-sm hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:hover:text-emerald-300"
                >
                  Marketing
                </Link>
              </li>
              <li aria-hidden="true">
                <ChevronRight className="h-3.5 w-3.5" />
              </li>
              <li aria-current="page" className="font-medium text-zinc-700 dark:text-zinc-200">
                Create Listing
              </li>
            </ol>
          </nav>
          <div className="mt-3">
            <h1 className="text-balance text-2xl font-semibold text-zinc-950 dark:text-white tracking-tight">
              Create a marketplace listing
            </h1>
            <p className="mt-1.5 max-w-[70ch] text-pretty text-sm leading-6 text-zinc-600 dark:text-zinc-400">
              Publish landlord properties assigned to you with the required listing
              permissions.
            </p>
          </div>
        </header>

        <section
          className="mt-5 rounded-xl border border-zinc-200 bg-white px-4 py-4 dark:border-zinc-800 dark:bg-zinc-900 sm:px-5"
          aria-labelledby="workflow-heading"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="workflow-heading"
              className="text-sm font-semibold text-zinc-950 dark:text-white"
            >
              Listing workflow
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Stage {currentStageIndex + 1} of 3
            </p>
          </div>
          <ol className="mt-4 grid gap-x-6 gap-y-4 md:grid-cols-3">
            {stages.map(workflowStage)}
          </ol>
        </section>

        <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_310px]">
          <section aria-labelledby="properties-heading">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2
                  id="properties-heading"
                  className="text-base font-semibold text-zinc-950 dark:text-white"
                >
                  {properties.length > 0 ? 'Eligible properties' : 'Property access'}
                </h2>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                  {properties.length > 0
                    ? `${properties.length} permitted ${
                        properties.length === 1 ? 'property' : 'properties'
                      } found. ${readyPropertyCount} ${
                        readyPropertyCount === 1 ? 'is' : 'are'
                      } ready for a new marketplace advert.`
                    : 'Only properties explicitly delegated to you can appear here.'}
                </p>
              </div>
              <Link
                href="/dashboard/agent/properties"
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:text-emerald-300 dark:hover:text-emerald-200"
              >
                View assigned properties
              </Link>
            </div>

            <AgentMarketingListingForm
              properties={properties}
              initialSourceListingId={sourceListingId}
              emptyContext={noEligibleContext}
            />
          </section>

          <GettingStarted />
        </div>

        <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-zinc-200 bg-white px-4 py-3 text-xs leading-5 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
          <Unlock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
          <p>
            Only the landlord can grant or revoke listing permission. Contact the
            assigned landlord if a property you manage is missing.
          </p>
        </div>
      </main>
    </DashboardShell>
  );
}
