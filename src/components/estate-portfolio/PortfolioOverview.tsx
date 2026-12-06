'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarPlus,
  CheckCircle2,
  CircleDollarSign,
  DoorOpen,
  FileUp,
  Home,
  Layers3,
  Plus,
  ShieldAlert,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import type { BuildingListResponse, PortfolioTab } from './types';
import {
  EmptyState,
  ErrorPanel,
  LoadingPanel,
  MetricCard,
  primaryButtonClass,
  relativeTime,
  secondaryButtonClass,
  StatusPill,
  formatNaira,
  formatDate,
  titleCase,
} from './primitives';

type OverviewProps = {
  orgId: string;
  organizationName: string;
  onOpenTab: (tab: PortfolioTab, filters?: { unitOccupancy?: string; buildingStatus?: string }) => void;
  onAddUnit: () => void;
};

export function PortfolioOverview({ orgId, organizationName, onOpenTab, onAddUnit }: OverviewProps) {
  const [data, setData] = useState<BuildingListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(true);

  useEffect(() => {
    try {
      setShowGuide(localStorage.getItem('propati:portfolio-guide-dismissed') !== 'true');
    } catch {
      setShowGuide(true);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`/api/orgs/${orgId}/buildings?limit=6&sort=-createdAt`, { cache: 'no-store' })
      .then((response) => readPortfolioResponse<BuildingListResponse>(response, 'Could not load portfolio data.'))
      .then((payload) => {
        if (!cancelled) setData(payload);
      })
      .catch((reason: Error) => {
        if (!cancelled) setError(reason.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [orgId]);

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <div key={index} className="h-24 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
        <LoadingPanel rows={5} />
      </div>
    );
  }

  if (error || !data) {
    return <ErrorPanel message={error || 'Portfolio data is unavailable.'} onRetry={() => window.location.reload()} />;
  }

  const summary = data.summary;
  const empty = summary.totalBuildings === 0 && summary.totalUnits === 0;
  const metricCards: Array<{
    label: string;
    value: string;
    detail: string;
    icon: typeof Home;
    tab: PortfolioTab;
    tone?: 'success' | 'warning' | 'danger';
    unitOccupancy?: string;
  }> = [
    { label: 'Estates', value: String(summary.totalEstates), detail: 'Managed records', icon: Home, tab: 'portfolio' },
    { label: 'Buildings', value: String(summary.totalBuildings), detail: 'Physical assets', icon: Building2, tab: 'buildings' },
    { label: 'Units', value: String(summary.totalUnits), detail: 'Registered', icon: Layers3, tab: 'units' },
    { label: 'Occupied', value: String(summary.occupiedUnits), detail: `${summary.occupancyRate}% occupancy`, icon: CheckCircle2, tab: 'units', tone: 'success', unitOccupancy: 'OCCUPIED' },
    { label: 'Vacant', value: String(summary.vacantUnits), detail: 'Ready to let', icon: DoorOpen, tab: 'units', unitOccupancy: 'VACANT' },
    { label: 'Maintenance', value: String(summary.underMaintenanceUnits), detail: 'Units affected', icon: Wrench, tab: 'units', tone: 'warning', unitOccupancy: 'maintenance' },
    { label: 'Reserved', value: String(summary.reservedUnits), detail: 'Held units', icon: CalendarPlus, tab: 'units', unitOccupancy: 'reserved' },
    { label: 'Occupancy', value: `${summary.occupancyRate}%`, detail: 'Portfolio average', icon: CircleDollarSign, tab: 'units', tone: summary.occupancyRate >= 75 ? 'success' : 'warning', unitOccupancy: 'OCCUPIED' },
  ];

  return (
    <div className="space-y-7">
      {showGuide && (
        <div className="flex items-start gap-3 rounded-xl border border-primary/15 bg-primary/[0.045] px-4 py-3.5">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-foreground">
              {empty ? 'Start with the physical property, then add inventory.' : `${organizationName} is ready for the next operating decision.`}
            </p>
            <p className="mt-0.5 text-sm leading-5 text-muted-foreground">
              {empty
                ? 'Create a building first, then register or generate its units. Listings remain a separate publication step.'
                : 'Use the queues below to resolve occupancy, maintenance, and listing gaps without leaving the portfolio.'}
            </p>
          </div>
          <button
            type="button"
            aria-label="Dismiss portfolio guidance"
            onClick={() => {
              setShowGuide(false);
              try {
                localStorage.setItem('propati:portfolio-guide-dismissed', 'true');
              } catch {
                // Local storage may be unavailable in private browsing.
              }
            }}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {empty ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(300px,.6fr)]">
          <EmptyState
            icon={Building2}
            title="Your portfolio is ready for its first property."
            description="Start by creating a building or importing your existing property inventory. Creating a building does not create residents or tenancy agreements."
            action={
              <>
                <Link href="/dashboard/estate-manager/portfolio/buildings/new" className={primaryButtonClass}>
                  <Plus className="h-4 w-4" /> Add Building
                </Link>
                <Link href="/dashboard/estate-manager/bulk-import" className={secondaryButtonClass}>
                  <FileUp className="h-4 w-4" /> Import Properties
                </Link>
              </>
            }
          />
          <div className="rounded-xl border border-border bg-card p-5">
            <p className="text-sm font-semibold text-foreground">What to expect</p>
            <ol className="mt-4 space-y-4">
              {[
                'Register the building and its address.',
                'Add, generate, or import units.',
                'Assign residents through the tenancy workflow.',
                'Publish eligible inventory as listings.',
              ].map((item, index) => (
                <li key={item} className="flex gap-3 text-sm text-muted-foreground">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-border bg-muted font-mono text-[11px] font-semibold text-foreground">{index + 1}</span>
                  <span className="pt-0.5 leading-5">{item}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      ) : (
        <>
          <section aria-labelledby="portfolio-summary-heading">
            <div className="mb-3 flex items-end justify-between gap-4">
              <div>
                <h2 id="portfolio-summary-heading" className="text-base font-semibold text-foreground">Portfolio summary</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">Live totals across registered property records.</p>
              </div>
              <span className="font-mono text-xs text-muted-foreground">{formatNaira(summary.totalMonthlyRent)} / month</span>
            </div>
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              {metricCards.map((metric) => (
                <MetricCard
                  key={metric.label}
                  label={metric.label}
                  value={metric.value}
                  detail={metric.detail}
                  icon={metric.icon}
                  tone={metric.tone}
                  onClick={() => onOpenTab(metric.tab, { unitOccupancy: metric.unitOccupancy })}
                />
              ))}
            </div>
          </section>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(320px,.75fr)]">
            <section className="overflow-hidden rounded-xl border border-border bg-card" aria-labelledby="recent-buildings-heading">
              <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-4">
                <div>
                  <h2 id="recent-buildings-heading" className="text-sm font-semibold text-foreground">Recently added buildings</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">Newest physical assets in this organisation.</p>
                </div>
                <button type="button" onClick={() => onOpenTab('buildings')} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
                  View all <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="divide-y divide-border">
                {data.data.length === 0 ? (
                  <div className="px-5 py-10 text-center text-sm text-muted-foreground">No buildings have been added yet.</div>
                ) : data.data.map((building) => {
                  const occupied = building.units?.filter((unit) => unit.occupancy === 'OCCUPIED').length || 0;
                  const total = building.units?.length || 0;
                  const rate = total ? Math.round((occupied / total) * 100) : 0;
                  return (
                    <Link
                      key={building.id}
                      href={`/dashboard/estate-manager/portfolio/buildings/${building.id}`}
                      className="group grid gap-3 px-5 py-4 transition-colors hover:bg-muted/40 sm:grid-cols-[minmax(0,1.5fr)_minmax(140px,.7fr)_auto] sm:items-center"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-semibold text-foreground">{building.name}</p>
                          <StatusPill value={building.operationalStatus} />
                        </div>
                        <p className="mt-1 truncate text-xs text-muted-foreground">
                          {[building.houseNumber, building.streetAddress, building.city].filter(Boolean).join(', ') || 'Address not set'}
                          <span className="mx-1.5 text-border">•</span>
                          {building.estate?.title || 'Standalone building'}
                        </p>
                      </div>
                      <div>
                        <div className="flex items-center justify-between gap-3 text-[11px]">
                          <span className="text-muted-foreground">{total} units</span>
                          <span className="font-mono tabular-nums text-foreground">{rate}%</span>
                        </div>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                          <div className="h-full rounded-full bg-primary" style={{ width: `${rate}%` }} />
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-3 sm:justify-end">
                        <time className="text-[11px] text-muted-foreground">{relativeTime(building.createdAt)}</time>
                        <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>

            <section className="rounded-xl border border-border bg-card" aria-labelledby="attention-heading">
              <div className="border-b border-border px-5 py-4">
                <h2 id="attention-heading" className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <ShieldAlert className="h-4 w-4 text-amber-600" /> Requires attention
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">Operational issues and unresolved work orders.</p>
              </div>
              <div className="divide-y divide-border">
                {data.attentionBuildings.length === 0 ? (
                  <div className="flex items-center gap-3 px-5 py-7 text-sm text-muted-foreground">
                    <CheckCircle2 className="h-4 w-4 text-primary" /> No building needs attention.
                  </div>
                ) : data.attentionBuildings.slice(0, 4).map((building) => (
                  <Link key={building.id} href={`/dashboard/estate-manager/portfolio/buildings/${building.id}?section=maintenance`} className="block px-5 py-3.5 hover:bg-muted/40">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">{building.name}</p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {building._count.maintenanceTickets > 0
                            ? `${building._count.maintenanceTickets} open work order${building._count.maintenanceTickets === 1 ? '' : 's'}`
                            : titleCase(building.operationalStatus)}
                        </p>
                      </div>
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                    </div>
                  </Link>
                ))}
              </div>
              <div className="border-t border-border p-3">
                <button type="button" onClick={() => onOpenTab('buildings')} className="flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold text-primary hover:bg-primary/5">
                  Review building health <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </section>
          </div>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(280px,.55fr)]">
            <section className="rounded-xl border border-border bg-card" aria-labelledby="activity-heading">
              <div className="flex items-center justify-between border-b border-border px-5 py-4">
                <div>
                  <h2 id="activity-heading" className="text-sm font-semibold text-foreground">Recent property activity</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">Auditable changes across the property registry.</p>
                </div>
              </div>
              <div className="divide-y divide-border">
                {data.recentActivity.length === 0 ? (
                  <p className="px-5 py-8 text-center text-sm text-muted-foreground">No property activity has been recorded yet.</p>
                ) : data.recentActivity.slice(0, 6).map((activity) => (
                  <div key={activity.id} className="flex gap-3 px-5 py-3.5">
                    <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-foreground">{activity.summary}</p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {activity.building.name} <span className="mx-1 text-border">•</span> {relativeTime(activity.createdAt)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-border bg-card p-5" aria-labelledby="quick-actions-heading">
              <h2 id="quick-actions-heading" className="text-sm font-semibold text-foreground">Quick management</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">Common property-registry tasks.</p>
              <div className="mt-4 space-y-2">
                <Link href="/dashboard/estate-manager/portfolio/buildings/new" className={`${primaryButtonClass} w-full`}>
                  <Plus className="h-4 w-4" /> Add Building
                </Link>
                <button type="button" onClick={onAddUnit} className={`${secondaryButtonClass} w-full`}>
                  <DoorOpen className="h-4 w-4" /> Add Unit
                </button>
                <Link href="/dashboard/estate-manager/bulk-import" className={`${secondaryButtonClass} w-full`}>
                  <FileUp className="h-4 w-4" /> Import Properties
                </Link>
                <button type="button" onClick={() => onOpenTab('listings')} className={`${secondaryButtonClass} w-full`}>
                  <Building2 className="h-4 w-4" /> Manage Listings
                </button>
              </div>
              <div className="mt-5 border-t border-border pt-4">
                <p className="text-[11px] font-semibold text-muted-foreground">Latest building added</p>
                <p className="mt-1 text-sm text-foreground">{data.data[0]?.name || 'None yet'}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{data.data[0] ? formatDate(data.data[0].createdAt) : 'Create your first building to begin.'}</p>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

async function readPortfolioResponse<T>(response: Response, fallback: string): Promise<T> {
  const raw = await response.text();
  let body: { error?: string } & Partial<T> = {};

  if (raw.trim()) {
    try {
      body = JSON.parse(raw) as { error?: string } & Partial<T>;
    } catch {
      throw new Error(`${fallback} The server returned an invalid response (HTTP ${response.status}).`);
    }
  }

  if (!response.ok) {
    throw new Error(body.error || `${fallback} (HTTP ${response.status}).`);
  }
  if (!raw.trim()) {
    throw new Error(`${fallback} The server returned an empty response.`);
  }
  return body as T;
}
