'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Building2, FileUp, Landmark, Plus, RefreshCw } from 'lucide-react';
import { useActiveOrganization, useActiveOrganizationId } from '@/contexts/ActiveOrganizationContext';
import { NoOrgState } from '@/components/organizations/NoOrgState';
import { BuildingsWorkspace } from './BuildingsWorkspace';
import { ListingsWorkspace } from './ListingsWorkspace';
import { PortfolioOverview } from './PortfolioOverview';
import { UnitsWorkspace } from './UnitsWorkspace';
import {
  WorkspaceTabs,
  primaryButtonClass,
  secondaryButtonClass,
} from './primitives';
import type { EstateOption, ListingRecord, ListingsResponse, BuildingListResponse, PortfolioTab } from './types';

export function PortfolioWorkspace({ initialTab = 'portfolio', initialBuildingId, openUnitComposer = false }: { initialTab?: PortfolioTab; initialBuildingId?: string; openUnitComposer?: boolean }) {
  const { organization, loading } = useActiveOrganization();
  const { orgId } = useActiveOrganizationId();
  const [tab, setTab] = useState<PortfolioTab>(initialTab);
  const [directoryVersion, setDirectoryVersion] = useState(0);
  const [counts, setCounts] = useState<Partial<Record<PortfolioTab, number>>>({});
  const [estates, setEstates] = useState<EstateOption[]>([]);
  const [directoryError, setDirectoryError] = useState<string | null>(null);
  const [directoryLoading, setDirectoryLoading] = useState(true);
  const directoryOrg = useRef<string | null>(null);
  const [unitFilter, setUnitFilter] = useState<string | undefined>();
  const [unitComposerRequest, setUnitComposerRequest] = useState(openUnitComposer ? 1 : 0);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    const refresh = () => setDirectoryVersion((value) => value + 1);
    window.addEventListener('estate-portfolio-changed', refresh);
    return () => window.removeEventListener('estate-portfolio-changed', refresh);
  }, []);

  useEffect(() => {
    if (!orgId) return;
    let cancelled = false;
    if (directoryOrg.current !== orgId) {
      directoryOrg.current = orgId;
      setDirectoryLoading(true);
    }
    setDirectoryError(null);
    Promise.all([
      fetch(`/api/orgs/${orgId}/buildings?limit=1`, { cache: 'no-store' }),
      fetch(`/api/orgs/${orgId}/listings?limit=100`, { cache: 'no-store' }),
    ])
      .then(async ([buildingResponse, listingResponse]) => {
        const buildingPayload = await readResponse<BuildingListResponse>(buildingResponse, 'Could not load the property directory.');
        const listingPayload = await readResponse<ListingsResponse>(listingResponse, 'Could not load estate records.');
        return { buildingPayload, listingPayload };
      })
      .then(({ buildingPayload, listingPayload }) => {
        if (cancelled) return;
        setCounts({
          buildings: buildingPayload.summary.totalBuildings,
          units: buildingPayload.summary.totalUnits,
          listings: listingPayload.pagination.total,
        });
        setEstates((listingPayload.data || []).filter((record: ListingRecord) => !record.listing.unit).map((record: ListingRecord) => ({
          id: record.listing.id,
          title: record.listing.title,
          address: record.listing.address,
          city: record.listing.city,
          state: record.listing.state,
          status: record.listing.status,
        })));
      })
      .catch((reason: Error) => {
        if (!cancelled) setDirectoryError(reason.message);
      })
      .finally(() => {
        if (!cancelled) setDirectoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [orgId, directoryVersion]);

  function selectTab(next: PortfolioTab, filters?: { unitOccupancy?: string; buildingStatus?: string }) {
    setTab(next);
    if (next === 'units') setUnitFilter(filters?.unitOccupancy);
    window.history.replaceState(null, '', `${window.location.pathname}?tab=${next}`);
  }

  function requestUnitComposer() {
    setTab('units');
    setUnitFilter(undefined);
    setUnitComposerRequest((value) => value + 1);
    window.history.replaceState(null, '', `${window.location.pathname}?tab=units`);
  }

  if (loading) {
    return (
      <div className="w-full space-y-5" aria-busy="true">
        <div className="h-5 w-40 animate-pulse rounded bg-muted" />
        <div className="h-10 w-64 animate-pulse rounded bg-muted" />
        <div className="h-12 w-full animate-pulse rounded bg-muted" />
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => <div key={index} className="h-24 animate-pulse rounded-xl bg-muted" />)}
        </div>
      </div>
    );
  }

  if (!organization || !orgId) {
    return (
      <NoOrgState
        title="No organisation selected"
        description="Create or link an estate-management organisation to build a verified property portfolio."
        actionLabel="Create Organisation"
        actionHref="/dashboard/estate-manager/organizations/new"
        secondaryLabel="Link Organisation"
        secondaryHref="/dashboard/estate-manager/invite-property-manager"
      />
    );
  }

  return (
    <main className="w-full">
      <header className="w-full">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-[-0.025em] text-foreground">Portfolio & property registry</h1>
              <span className="inline-flex min-h-6 items-center gap-1.5 rounded-full border border-primary/20 bg-primary/[0.06] px-2.5 text-[11px] font-semibold text-primary">
                <Landmark className="h-3 w-3" /> {organization.name}
              </span>
            </div>
            <p className="mt-1.5 max-w-[72ch] text-sm leading-6 text-muted-foreground">
              Manage physical buildings, unit inventory, occupancy and marketplace publication from one operating workspace.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/dashboard/estate-manager/bulk-import" className={secondaryButtonClass}>
              <FileUp className="h-4 w-4" /> Import
            </Link>
            <button type="button" onClick={requestUnitComposer} className={secondaryButtonClass}>
              <Plus className="h-4 w-4" /> Add Unit
            </button>
            <Link href="/dashboard/estate-manager/portfolio/buildings/new" className={primaryButtonClass}>
              <Building2 className="h-4 w-4" /> Add Building
            </Link>
          </div>
        </div>
        <div className="mt-5">
          <WorkspaceTabs active={tab} counts={counts} onChange={selectTab} />
        </div>
      </header>

      <section
        id={`${tab}-panel`}
        role="tabpanel"
        aria-labelledby={`${tab}-tab`}
        className="min-w-0 pt-6"
      >
        {directoryError && (
          <div className="mb-5">
            <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-500/20 bg-amber-500/[0.045] px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
              <span>{directoryError}</span>
              <button type="button" onClick={() => window.location.reload()} className="inline-flex items-center gap-1 text-xs font-semibold"><RefreshCw className="h-3.5 w-3.5" /> Retry</button>
            </div>
          </div>
        )}

        {tab === 'portfolio' && (
          <PortfolioOverview
            orgId={orgId}
            organizationName={organization.name}
            estates={estates}
            onOpenTab={selectTab}
            onAddUnit={requestUnitComposer}
          />
        )}
        {tab === 'buildings' && (
          directoryLoading
            ? <DirectorySkeleton />
            : <BuildingsWorkspace orgId={orgId} estates={estates} />
        )}
        {tab === 'units' && (
          directoryLoading
            ? <DirectorySkeleton />
            : <UnitsWorkspace orgId={orgId} estates={estates} initialOccupancy={unitFilter} initialBuildingId={initialBuildingId} composerRequest={unitComposerRequest} />
        )}
        {tab === 'listings' && (
          directoryLoading
            ? <DirectorySkeleton />
            : <ListingsWorkspace orgId={orgId} />
        )}
      </section>
    </main>
  );
}

async function readResponse<T extends Record<string, unknown>>(response: Response, fallback: string): Promise<T> {
  const raw = await response.text();
  let payload: { error?: string } & Partial<T> = {};
  if (raw.trim()) {
    try {
      payload = JSON.parse(raw) as { error?: string } & Partial<T>;
    } catch {
      throw new Error(`${fallback} The server returned an invalid response (HTTP ${response.status}).`);
    }
  }
  if (!response.ok) throw new Error(payload.error || `${fallback} (HTTP ${response.status}).`);
  if (!raw.trim()) throw new Error(`${fallback} The server returned an empty response.`);
  return payload as T;
}

function DirectorySkeleton() {
  return (
    <div className="space-y-4" aria-busy="true">
      <div className="h-7 w-48 animate-pulse rounded bg-muted" />
      <div className="h-16 animate-pulse rounded-xl bg-muted" />
      <div className="h-80 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
