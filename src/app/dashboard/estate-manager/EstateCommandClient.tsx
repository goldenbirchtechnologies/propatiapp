'use client';

import { useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Building2,
  AlertTriangle,
  Activity,
  Wrench,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Search,
  ChevronLeft,
  ChevronRight,
  Plus,
  TrendingUp,
  ShieldAlert,
  ArrowRight,
  Megaphone,
  ChevronDown,
  ChartPie,
  CalendarDays,
  Clock3,
  CircleCheck,
  X,
} from 'lucide-react';
import {
  useEstateCommand,
  formatRelativeAge,
  type EstateCommandUnit,
  type EstateCommandData,
} from '@/hooks/useEstateCommand';
import { useCreateOrganizationTicket } from '@/hooks/useOrganizationTickets';
import { useActiveOrganization, useActiveOrganizationId } from '@/contexts/ActiveOrganizationContext';
import { ESTATE_MANAGER_NAVIGATION } from '@/lib/navigation';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { NoOrgState } from '@/components/organizations/NoOrgState';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger, DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';

// ─── Design tokens ───────────────────────────────────────────────────────────
// Estate-manager theme: Sovereign (#006c49 / --accent), elevated surfaces.
const ACCENT = 'var(--accent)';
const SUCCESS = 'var(--sovereign)';
const WARN = '#f59e0b';
const DANGER = 'var(--destructive)';

const CARD = 'glass-card';
const PANEL = 'glass-card';

// ─── Formatting helpers ──────────────────────────────────────────────────────
function ngn(amount: number): string {
  return `₦${Math.round(amount).toLocaleString('en-NG')}`;
}

function compactNgn(amount: number): string {
  if (amount >= 1e9) return `₦${(amount / 1e9).toFixed(2)}B`;
  if (amount >= 1e6) return `₦${(amount / 1e6).toFixed(2)}M`;
  if (amount >= 1e3) return `₦${(amount / 1e3).toFixed(1)}k`;
  return `₦${Math.round(amount)}`;
}

function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-NG', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

type RangePreset = 'today' | 'week' | 'month' | 'quarter' | 'year' | 'custom';

function dateInputValue(value: Date): string {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function periodForPreset(preset: RangePreset, customFrom: string, customTo: string) {
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  let from = new Date(start);
  let label = 'Today';

  if (preset === 'week') {
    from.setDate(from.getDate() - ((from.getDay() + 6) % 7));
    label = 'This week';
  } else if (preset === 'month') {
    from = new Date(start.getFullYear(), start.getMonth(), 1);
    label = 'This month';
  } else if (preset === 'quarter') {
    from = new Date(start.getFullYear(), Math.floor(start.getMonth() / 3) * 3, 1);
    label = 'This quarter';
  } else if (preset === 'year') {
    from = new Date(start.getFullYear(), 0, 1);
    label = 'This year';
  } else if (preset === 'custom') {
    from = customFrom ? new Date(`${customFrom}T00:00:00`) : new Date(start.getFullYear(), start.getMonth(), 1);
    label = 'Custom range';
  }

  const to = preset === 'custom' && customTo ? new Date(`${customTo}T00:00:00`) : start;
  return { from: dateInputValue(from), to: dateInputValue(to), label };
}

function formatPercentChange(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  const rounded = Math.abs(value) < 10 ? value.toFixed(1) : Math.round(value).toString();
  return `${value > 0 ? '+' : ''}${rounded}% vs prior period`;
}

const TYPE_LABELS: Record<string, string> = {
  apartment: 'Apartment',
  house: 'House',
  duplex: 'Duplex',
  land: 'Land',
  office: 'Office',
  shop: 'Shop',
  warehouse: 'Warehouse',
};

function titleize(value: string): string {
  return value
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

// ─── Loading / error primitives ──────────────────────────────────────────────
function PanelSkeleton({ rows = 3, tall = false }: { rows?: number; tall?: boolean }) {
  return (
    <div className={`${PANEL} p-6 space-y-4`} aria-busy="true" aria-live="polite">
      <Skeleton className="h-5 w-48" />
      <Skeleton className={tall ? 'h-44 w-full' : 'h-3 w-full'} />
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-12 w-full" />
      ))}
    </div>
  );
}

function KpiSkeleton() {
  return (
    <div className={`${PANEL} p-6 space-y-4`} aria-busy="true">
      <div className="flex items-center justify-between">
        <Skeleton className="h-8 w-8 rounded-xl" />
        <Skeleton className="h-5 w-20 rounded-full" />
      </div>
      <Skeleton className="h-3 w-32" />
      <Skeleton className="h-8 w-24" />
      <Skeleton className="h-10 w-full rounded-lg" />
    </div>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className={`${PANEL} p-8 text-center space-y-3`}>
      <ShieldAlert className="mx-auto h-8 w-8" style={{ color: DANGER }} />
      <p className="text-sm font-semibold" style={{ color: 'var(--text)' }}>
        Could not load operations data
      </p>
      <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
        {message}
      </p>
      <Button variant="outline" size="sm" onClick={onRetry} className="gap-2">
        <RefreshCw className="h-3.5 w-3.5" /> Retry
      </Button>
    </div>
  );
}

function EmptyPanel({ icon: Icon, title, description, action }: {
  icon: typeof Wrench;
  title: string;
  description: string;
  action?: { label: string; href: string };
}) {
  return (
    <div className="py-10 text-center space-y-2">
      <Icon className="mx-auto h-7 w-7 opacity-40" style={{ color: 'var(--muted-foreground)' }} />
      <p className="text-sm font-medium" style={{ color: 'var(--text)' }}>{title}</p>
      <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>{description}</p>
      {action && (
        <Button asChild variant="outline" size="sm" className="mt-2">
          <Link href={action.href}>{action.label}</Link>
        </Button>
      )}
    </div>
  );
}

// ─── Status pills ────────────────────────────────────────────────────────────
function Pill({ label, tone }: { label: string; tone: 'success' | 'warn' | 'danger' | 'primary' | 'muted' }) {
  const tones: Record<string, string> = {
    success: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300',
    warn: 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300',
    danger: 'bg-destructive/15 text-destructive',
    primary: 'bg-accent/15 text-accent',
    muted: 'bg-surface-container-high text-muted-foreground',
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${tones[tone]}`}>
      {label}
    </span>
  );
}

const TICKET_STATUS_TONE: Record<string, 'success' | 'warn' | 'danger' | 'primary' | 'muted'> = {
  open: 'warn',
  assigned: 'primary',
  in_progress: 'primary',
  resolved: 'success',
  closed: 'muted',
};

const CHARGE_STATUS_TONE: Record<string, 'success' | 'warn' | 'danger' | 'primary' | 'muted'> = {
  paid: 'success',
  draft: 'muted',
  sent: 'primary',
  partial: 'warn',
  overdue: 'danger',
  cancelled: 'muted',
};

// ─── KPI card ────────────────────────────────────────────────────────────────
function KpiCard({
  icon: Icon,
  badge,
  badgeTone = 'success',
  label,
  value,
  valueSuffix,
  footerLeft,
  footerRight,
  footerRightTone = 'primary',
  href,
  detailRows,
  progress,
}: {
  icon: typeof Building2;
  badge: string;
  badgeTone?: 'success' | 'warn' | 'danger' | 'primary' | 'muted';
  label: string;
  value: string;
  valueSuffix?: string;
  footerLeft: string;
  footerRight: string;
  footerRightTone?: 'success' | 'warn' | 'danger' | 'primary';
  href?: string;
  detailRows?: Array<{ label: string; value: string }>;
  progress?: number | null;
}) {
  const safeProgress = progress === null || progress === undefined ? null : Math.max(0, Math.min(progress, 100));
  const content = (
    <>
      <div className="em-kpi-title"><Icon size={18} />{label}{href && <ArrowRight size={15} />}</div>
      <div className="em-kpi-number">
        <strong>{value}</strong>
        {valueSuffix && <span>{valueSuffix}</span>}
      </div>
      <div className="em-kpi-status"><Pill label={badge} tone={badgeTone} /></div>
      {safeProgress !== null && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-container-high" role="meter" aria-label="Occupancy rate" aria-valuemin={0} aria-valuemax={100} aria-valuenow={safeProgress}>
          <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${safeProgress}%` }} />
        </div>
      )}
      {detailRows && detailRows.length > 0 && (
        <dl className="mt-4 space-y-2 border-t border-border/70 pt-3">
          {detailRows.map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-3 text-xs">
              <dt style={{ color: 'var(--muted-foreground)' }}>{row.label}</dt>
              <dd className="text-right font-semibold tabular-nums" style={{ color: 'var(--text)' }}>{row.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="em-kpi-footer">
        <span className="text-xs" style={{ color: 'var(--muted-foreground)' }}>{footerLeft}</span>
        <span className="text-xs font-bold" style={{ color: footerRightTone === 'success' ? SUCCESS : footerRightTone === 'warn' ? WARN : footerRightTone === 'danger' ? DANGER : ACCENT }}>
          {footerRight}
        </span>
      </div>
    </>
  );
  const className = `em-kpi ${CARD} ${href ? 'group cursor-pointer transition-colors hover:bg-surface-container-low/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2' : ''} block p-5`;
  return href ? <Link href={href} className={className}>{content}</Link> : <div className={className}>{content}</div>;
}

// ─── Units table ─────────────────────────────────────────────────────────────
type UnitFilter = 'all' | 'overdue' | 'maintenance' | 'vacant';

const PAGE_SIZE = 10;

function UnitsTable({
  units,
  overdueUnitIds,
  canViewFinance,
  canViewTenants,
  canViewOccupancy,
  canViewMaintenance,
  canViewMaintenanceDetails,
}: {
  units: EstateCommandUnit[];
  overdueUnitIds: Set<string>;
  canViewFinance: boolean;
  canViewTenants: boolean;
  canViewOccupancy: boolean;
  canViewMaintenance: boolean;
  canViewMaintenanceDetails: boolean;
}) {
  const [filter, setFilter] = useState<UnitFilter>('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const tabs: Array<{ key: UnitFilter; label: string }> = [
    { key: 'all', label: `All Units (${units.length})` },
    ...(canViewFinance ? [{ key: 'overdue' as const, label: `Overdue (${units.filter((u) => overdueUnitIds.has(u.id)).length})` }] : []),
    ...(canViewMaintenance ? [{ key: 'maintenance' as const, label: `Maintenance (${units.filter((u) => u.status === 'MAINTENANCE').length})` }] : []),
    ...(canViewOccupancy ? [{ key: 'vacant' as const, label: `Vacant (${units.filter((u) => u.occupancy === 'VACANT').length})` }] : []),
  ];
  const activeFilter = tabs.some((tab) => tab.key === filter) ? filter : 'all';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return units.filter((u) => {
      const matchesQuery =
        !q ||
        u.unitNumber.toLowerCase().includes(q) ||
        (u.buildingName ?? '').toLowerCase().includes(q) ||
        (u.listing?.title ?? '').toLowerCase().includes(q) ||
        (u.currentTenant?.fullName ?? '').toLowerCase().includes(q);

      const matchesFilter =
        activeFilter === 'all' ? true
        : activeFilter === 'maintenance' ? u.status === 'MAINTENANCE'
        : activeFilter === 'vacant' ? u.occupancy === 'VACANT'
        : overdueUnitIds.has(u.id);

      return matchesQuery && matchesFilter;
    });
  }, [units, query, activeFilter, overdueUnitIds]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="space-y-5">
      {/* Controls */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div>
          <h2 className="text-lg font-bold tracking-tight" style={{ color: 'var(--text)' }}>
            Properties and units
          </h2>
          <p className="text-sm" style={{ color: 'var(--muted-foreground)' }}>
            Current unit records and the operational details available to your workspace role.
          </p>
        </div>
        <div className="flex flex-col gap-2 xl:flex-row xl:items-center">
          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-surface-container-high/60 p-1">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => { setFilter(tab.key); setPage(1); }}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  activeFilter === tab.key
                    ? 'bg-surface-highlight'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
                style={activeFilter === tab.key ? { color: 'var(--text)' } : undefined}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2" style={{ color: 'var(--muted-foreground)' }} />
            <Input
              value={query}
              onChange={(e) => { setQuery(e.target.value); setPage(1); }}
              placeholder="Search unit, resident, estate…"
              className="h-9 w-full pl-9 text-xs sm:w-56"
            />
          </div>
        </div>
      </div>

      {/* Table */}
      {pageRows.length === 0 ? (
        <EmptyPanel
          icon={Building2}
          title={units.length === 0 ? 'No units registered yet' : 'No units match these filters'}
          description={
            units.length === 0
              ? 'Register units to track occupancy, service charges and maintenance from here.'
              : 'Try a different filter or clear your search.'
          }
          action={units.length === 0 ? { label: 'Add units', href: '/dashboard/estate-manager/units' } : undefined}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="em-table w-full text-left">
            <thead>
              <tr className="bg-surface-elevated text-[11px] font-semibold " style={{ color: 'var(--muted-foreground)' }}>
                <th className="px-4 py-3.5">Unit &amp; resident</th>
                <th className="px-4 py-3.5">Estate &amp; type</th>
                <th className="px-4 py-3.5">Rent / charge</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((u, idx) => {
                const isOverdue = overdueUnitIds.has(u.id);
                const isMaintenance = u.status === 'MAINTENANCE';
                return (
                  <tr
                    key={u.id}
                    className="transition-colors hover:bg-surface-container-high/40"
                    style={{
                      background: idx % 2 === 0 ? 'color-mix(in srgb, var(--surface) 85%, transparent)' : undefined,
                    }}
                  >
                    {/* Resident */}
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-3">
                        <div
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold"
                          style={{
                            background: u.occupancy === 'OCCUPIED' ? 'var(--em-soft)' : 'var(--muted)',
                            color: u.occupancy === 'OCCUPIED' ? ACCENT : 'var(--text)',
                          }}
                        >
                          {u.unitNumber.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold" style={{ color: 'var(--text)' }}>
                            {canViewTenants ? u.currentTenant?.fullName ?? 'No resident linked' : canViewOccupancy && u.occupancy === 'OCCUPIED' ? 'Resident details restricted' : 'Unit record'}
                          </p>
                          <p className="truncate text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                            {canViewOccupancy ? titleize(u.occupancy) : 'Resident status restricted'}
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* Estate & typology */}
                    <td data-label="Estate & type" className="px-4 py-4">
                      <p className="text-sm" style={{ color: 'var(--text)' }}>
                        {u.listing?.title ?? u.buildingName ?? 'Unassigned estate'}
                      </p>
                      <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                        {u.bedrooms}-Bed {TYPE_LABELS[u.type] ?? titleize(u.type)} • Unit {u.unitNumber}
                      </p>
                    </td>

                    {/* Service charge */}
                    <td data-label="Rent / charge" className="px-4 py-4">
                      {canViewFinance ? <>
                        <p className="text-sm font-semibold font-mono" style={{ color: 'var(--text)' }}>Rent {u.rent === null ? '—' : ngn(u.rent)}</p>
                        <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>Service charge {u.serviceCharge === null ? '—' : ngn(u.serviceCharge)}</p>
                      </> : <span className="text-xs" style={{ color: 'var(--muted-foreground)' }}>Restricted</span>}
                    </td>

                    {/* Status */}
                    <td data-label="Status" className="px-4 py-4">
                      <div className="flex flex-col gap-1">
                        {canViewMaintenance && isMaintenance ? (
                          <Pill label="Maintenance" tone="warn" />
                        ) : canViewOccupancy && u.occupancy === 'VACANT' ? (
                          <Pill label="Vacant" tone="muted" />
                        ) : canViewOccupancy && u.occupancy === 'NOTICE_GIVEN' ? (
                          <Pill label="Notice Given" tone="warn" />
                        ) : canViewOccupancy && u.occupancy === 'OCCUPIED' ? (
                          <Pill label="Occupied" tone="success" />
                        ) : <Pill label="Restricted" tone="muted" />}
                        {canViewFinance && isOverdue && <Pill label="Service charge overdue" tone="danger" />}
                        {canViewMaintenance && u.nextMaintenanceDate && (
                          <span className="text-[10px]" style={{ color: 'var(--muted-foreground)' }}>
                            Next svc {formatDate(u.nextMaintenanceDate)}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-4">
                      <div className="flex items-center justify-end gap-1">
                        <Button asChild size="sm" variant="ghost" className="h-8 w-8 p-0" title="View unit">
                          <Link href={`/dashboard/estate-manager/units/${u.id}`}>
                            <Building2 className="h-3.5 w-3.5" />
                          </Link>
                        </Button>
                        {canViewMaintenance && canViewMaintenanceDetails && (isMaintenance || isOverdue) ? (
                          <Button asChild size="sm" variant="ghost" className="h-8 w-8 p-0" title="Open maintenance">
                            <Link href="/dashboard/estate-manager/maintenance">
                              <Wrench className="h-3.5 w-3.5" />
                            </Link>
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      <div className="flex flex-col items-center justify-between gap-3 rounded-xl bg-surface-container-lowest/20 px-4 py-2.5 sm:flex-row">
        <span className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
          {filtered.length === 0
            ? 'No units to display'
            : `Showing ${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(safePage * PAGE_SIZE, filtered.length)} of ${filtered.length} units`}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage(safePage - 1)}
            className="inline-flex items-center gap-1 rounded-lg bg-surface-container px-3 py-1.5 text-xs font-medium transition-colors hover:bg-surface-highlight disabled:opacity-40"
            style={{ color: 'var(--muted-foreground)' }}
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Previous
          </button>
          <span
            className="rounded-lg bg-primary-container px-3 py-1.5 text-xs font-semibold text-white"
          >
            {safePage}
          </span>
          <span className="text-xs" style={{ color: 'var(--muted-foreground)' }}>of {totalPages}</span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage(safePage + 1)}
            className="inline-flex items-center gap-1 rounded-lg bg-surface-container px-3 py-1.5 text-xs font-medium transition-colors hover:bg-surface-highlight disabled:opacity-40"
            style={{ color: 'var(--muted-foreground)' }}
          >
            Next <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Maintenance dispatch panel ──────────────────────────────────────────────
function MaintenancePanel({ data }: { data: EstateCommandData }) {
  const { recentTickets, workOrders } = data;
  const canViewMaintenance = data.permissions.canViewMaintenance;
  const canViewDetails = data.permissions.canViewMaintenanceDetails;

  return (
    <div className={`${PANEL} flex flex-col justify-between p-6`}>
      <div>
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/15" style={{ color: ACCENT }}>
              <Wrench className="h-4 w-4" />
            </div>
            <h3 className="text-base font-bold" style={{ color: 'var(--text)' }}>Maintenance Dispatch</h3>
          </div>
          <Pill label={canViewMaintenance ? `${workOrders.open} Open` : 'Restricted'} tone={canViewMaintenance && workOrders.open > 0 ? 'primary' : 'muted'} />
        </div>

        {!canViewMaintenance ? (
          <p className="rounded-md bg-surface-container-low p-4 text-sm" style={{ color: 'var(--muted-foreground)' }}>Maintenance records are restricted for this workspace role.</p>
        ) : !canViewDetails ? (
          <div className="rounded-md bg-surface-container-low p-4">
            <p className="text-sm font-medium" style={{ color: 'var(--text)' }}>{workOrders.open} open work orders</p>
            <p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>This role can view maintenance summaries. Work order details are restricted.</p>
          </div>
        ) : recentTickets.length === 0 ? (
          <EmptyPanel
            icon={Wrench}
            title="No work orders open"
            description="Tenant and facility tickets will appear here for dispatch."
            action={{ label: 'Open maintenance desk', href: '/dashboard/estate-manager/maintenance' }}
          />
        ) : (
          <div className="space-y-2.5">
            {recentTickets.slice(0, 5).map((t) => (
              <div key={t.id} className="rounded-lg bg-surface-container/60 p-3 transition-colors hover:bg-surface-container">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold" style={{ color: 'var(--text)' }}>{t.title}</p>
                    <p className="truncate text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                      {titleize(t.category)}
                      {t.listing?.title ? ` • ${t.listing.title}` : ''}
                      {t.raisedBy ? ` • Raised by ${t.raisedBy}` : ''}
                    </p>
                  </div>
                  <Pill label={titleize(t.status)} tone={TICKET_STATUS_TONE[t.status] ?? 'muted'} />
                </div>
                <div className="mt-2 flex items-center justify-between pt-1">
                  <span className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                    {titleize(t.priority)} priority
                    {t.assignedTo ? ` • ${t.assignedTo}` : ' • Unassigned'}
                  </span>
                  <Link
                    href={`/dashboard/estate-manager/maintenance/${t.id}`}
                    className="text-[11px] font-medium hover:underline"
                    style={{ color: ACCENT }}
                  >
                    Dispatch
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {canViewDetails && <div className="mt-4">
        <Button asChild variant="outline" size="sm" className="w-full gap-1">
          <Link href="/dashboard/estate-manager/maintenance">
            View all {workOrders.total} work orders <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>}
    </div>
  );
}

interface EstateFinancials {
  kpis: {
    billed: number;
    collected: number;
    receivables: number;
    expensesIncurred: number;
    collectionRate: number | null;
    change?: {
      billed: number | null;
      collected: number | null;
      receivables: number | null;
    };
  };
  revenueBreakdown: Array<{
    label: string;
    billed: number;
    collected: number;
    outstanding: number;
  }>;
  monthlyTrend: Array<{
    month: string;
    billed: number;
    collected: number;
    expensesIncurred: number;
  }>;
  attention: Array<{
    id: string;
    label: string;
    count: number;
    amount: number | null;
    urgency: 'high' | 'medium' | 'low';
    href: string;
  }>;
  hasActivity: boolean;
}

function FinancialTrendChart({ months }: { months: EstateFinancials['monthlyTrend'] }) {
  const max = Math.max(0, ...months.map((month) => Math.max(month.billed, month.collected)));
  if (max === 0) {
    return (
      <EmptyPanel
        icon={TrendingUp}
        title="No financial activity in this period"
        description="Billed income and collections will appear here after a billing cycle or payment is recorded."
        action={{ label: 'Open financial reports', href: '/dashboard/estate-manager/financials' }}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4 text-xs" style={{ color: 'var(--muted-foreground)' }}>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-primary/35" /> Billed</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-primary" /> Collected</span>
      </div>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
        {months.map((month) => {
          const billedHeight = Math.max(2, (month.billed / max) * 100);
          const collectedHeight = Math.max(2, (month.collected / max) * 100);
          return (
            <div key={month.month} className="min-w-0 text-center">
              <div className="flex h-28 items-end justify-center gap-1 rounded-md bg-surface-container-low/70 px-2 pt-2" aria-label={`${month.month}: ${ngn(month.billed)} billed, ${ngn(month.collected)} collected`}>
                <div className="w-3 rounded-t bg-primary/35" style={{ height: `${billedHeight}%` }} title={`Billed ${ngn(month.billed)}`} />
                <div className="w-3 rounded-t bg-primary" style={{ height: `${collectedHeight}%` }} title={`Collected ${ngn(month.collected)}`} />
              </div>
              <span className="mt-2 block truncate text-[10px] font-medium" style={{ color: 'var(--muted-foreground)' }}>{month.month}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function QuickWorkOrderForm({
  orgId,
  buildings,
  units,
  initialPriority,
  onCancel,
  onCreated,
}: {
  orgId: string;
  buildings: EstateCommandData['buildings'];
  units: EstateCommandUnit[];
  initialPriority: 'medium' | 'urgent';
  onCancel: () => void;
  onCreated: () => void;
}) {
  const createTicket = useCreateOrganizationTicket();
  const { toast } = useToast();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [buildingId, setBuildingId] = useState(buildings[0]?.id ?? '');
  const [unitId, setUnitId] = useState('');
  const [category, setCategory] = useState('other');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>(initialPriority);
  const unitsInBuilding = units.filter((unit) => unit.buildingId === buildingId);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const selectedBuilding = buildings.find((building) => building.id === buildingId);
    if (!selectedBuilding) {
      toast({ title: 'Choose a building', description: 'Select the location for this work order.', variant: 'destructive' });
      return;
    }
    const selectedUnit = unitsInBuilding.find((unit) => unit.id === unitId);
    try {
      await createTicket.mutateAsync({
        orgId,
        buildingId,
        listingId: selectedUnit?.listing?.id ?? selectedBuilding.estateListingId ?? undefined,
        unitId: selectedUnit?.id,
        title: title.trim(),
        description: description.trim() || undefined,
        category: category as 'plumbing' | 'electrical' | 'structural' | 'security' | 'cleaning' | 'other',
        priority,
      });
      toast({ title: 'Work order created', description: 'The maintenance team can now review and assign it.' });
      onCreated();
    } catch (error) {
      toast({
        title: 'Work order could not be created',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    }
  };

  const fieldClass = 'mt-1 h-10 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary';

  return (
    <form onSubmit={submit} className="glass-card space-y-4 p-5" aria-label="Create work order">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold" style={{ color: 'var(--text)' }}>{priority === 'urgent' ? 'Report an urgent issue' : 'Create a work order'}</h2>
          <p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>This creates a maintenance ticket in the existing operations workflow.</p>
        </div>
        <button type="button" onClick={onCancel} className="rounded-md p-1.5 text-muted-foreground hover:bg-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label="Close work order form">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-medium" style={{ color: 'var(--text)' }}>
          Building <span className="text-destructive" aria-hidden="true">*</span>
          <select className={fieldClass} required value={buildingId} onChange={(event) => { setBuildingId(event.target.value); setUnitId(''); }}>
            <option value="">Select building</option>
            {buildings.map((building) => <option key={building.id} value={building.id}>{building.name}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium" style={{ color: 'var(--text)' }}>
          Unit <span className="font-normal text-muted-foreground">(optional)</span>
          <select className={fieldClass} value={unitId} onChange={(event) => setUnitId(event.target.value)} disabled={unitsInBuilding.length === 0}>
            <option value="">Building level</option>
            {unitsInBuilding.map((unit) => <option key={unit.id} value={unit.id}>{unit.unitNumber}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium" style={{ color: 'var(--text)' }}>
          Issue title
          <Input className="mt-1" required minLength={5} maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Water leak in ground floor lobby" />
        </label>
        <label className="text-xs font-medium" style={{ color: 'var(--text)' }}>
          Category
          <select className={fieldClass} value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="other">Other</option>
            <option value="plumbing">Plumbing</option>
            <option value="electrical">Electrical</option>
            <option value="structural">Structural</option>
            <option value="security">Security</option>
            <option value="cleaning">Cleaning</option>
          </select>
        </label>
        <label className="text-xs font-medium" style={{ color: 'var(--text)' }}>
          Priority
          <select className={fieldClass} value={priority} onChange={(event) => setPriority(event.target.value as 'low' | 'medium' | 'high' | 'urgent')}>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </select>
        </label>
        <label className="text-xs font-medium sm:col-span-2" style={{ color: 'var(--text)' }}>
          Description <span className="font-normal text-muted-foreground">(optional)</span>
          <textarea className={`${fieldClass} h-auto min-h-20 py-2`} maxLength={2000} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Add details that will help the team assess the issue." />
        </label>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
        <Button type="submit" disabled={createTicket.isPending || !buildingId}>
          {createTicket.isPending ? 'Creating…' : 'Create work order'}
        </Button>
      </div>
    </form>
  );
}

function BusinessVerificationBanner({ orgId, isVerified }: { orgId: string; isVerified: boolean }) {
  const [dismissed, setDismissed] = useState(false);
  const verificationQuery = useQuery({
    queryKey: ['estate-business-verification', orgId],
    queryFn: async () => {
      const response = await fetch(`/api/dashboard/estate-manager/verifications?orgId=${encodeURIComponent(orgId)}`, { cache: 'no-store' });
      if (!response.ok) throw new Error('Could not load verification status');
      return response.json() as Promise<{ business?: Array<{ status: string }> }>;
    },
    enabled: !!orgId && !isVerified,
    staleTime: 60_000,
  });
  const status = verificationQuery.data?.business?.[0]?.status?.toLowerCase() ?? 'not_started';
  const complete = isVerified || ['verified', 'approved'].includes(status);

  if (complete || dismissed) return null;

  const rejected = status === 'rejected';
  const inReview = ['in_review', 'under_review', 'submitted'].includes(status);
  const message = verificationQuery.isLoading
    ? 'Checking your business verification status…'
    : verificationQuery.isError
      ? 'Business verification needs attention. Open the verification centre to check the latest status.'
      : rejected
        ? 'Your submission was rejected. Update the requested details and submit it again.'
        : inReview
          ? 'Your business documents are with the verification team.'
          : 'Submit your business details to finish setting up your workspace.';

  return (
    <div className={`em-reminder flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between ${rejected ? 'border-destructive/30 bg-destructive/5' : 'border-amber-300/70 bg-amber-50/70 dark:border-amber-500/20 dark:bg-amber-500/5'}`} role="status">
      <div className="flex items-start gap-3">
        <ShieldCheck className={`mt-0.5 h-4 w-4 shrink-0 ${rejected ? 'text-destructive' : 'text-amber-700 dark:text-amber-300'}`} />
        <div>
          <p className="text-sm font-semibold" style={{ color: 'var(--text)' }}>{rejected ? 'Verification needs a correction' : inReview ? 'Business verification in review' : 'Business verification incomplete'}</p>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--muted-foreground)' }}>{message}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2 pl-7 sm:pl-0">
        <Button asChild size="sm" variant={rejected ? 'destructive' : 'default'}>
          <Link href="/dashboard/estate-manager/verification">{inReview ? 'View status' : 'Continue verification'}</Link>
        </Button>
        <button type="button" onClick={() => setDismissed(true)} className="rounded-md p-2 text-muted-foreground hover:bg-background/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label="Dismiss verification notice temporarily" title="Dismiss temporarily">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

// ─── Main dashboard ──────────────────────────────────────────────────────────
export default function EstateCommandClient({ userName }: { userName: string }) {
  const { organization, organizations, loading: orgLoading, setOrganization } = useActiveOrganization();
  const { orgId } = useActiveOrganizationId();
  const [reportOpen, setReportOpen] = useState(false);
  const [propertyId, setPropertyId] = useState('');
  const [rangePreset, setRangePreset] = useState<RangePreset>('month');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [showWorkOrderForm, setShowWorkOrderForm] = useState(false);
  const [workOrderPriority, setWorkOrderPriority] = useState<'medium' | 'urgent'>('medium');
  const [syncedAt, setSyncedAt] = useState<Date | null>(null);
  const period = useMemo(() => periodForPreset(rangePreset, customFrom, customTo), [rangePreset, customFrom, customTo]);
  const rangeIsValid = period.from <= period.to;
  const { data, isLoading, error, refetch, isFetching, dataUpdatedAt } = useEstateCommand(orgId, propertyId || null);
  const financialQuery = useQuery({
    queryKey: ['estate-manager-financials', orgId ?? 'none', propertyId || 'all', period.from, period.to],
    queryFn: async () => {
      const params = new URLSearchParams({ orgId: orgId!, from: period.from, to: period.to });
      if (propertyId) params.set('propertyId', propertyId);
      const response = await fetch(`/api/dashboard/estate-manager/financials?${params.toString()}`, { cache: 'no-store' });
      const json = await response.json();
      if (!response.ok) throw new Error(json?.error || `Financial report failed (${response.status})`);
      return json as EstateFinancials & { noOrg?: boolean };
    },
    enabled: !!orgId && !orgLoading && rangeIsValid && data?.permissions.canViewFinance === true,
    staleTime: 30_000,
  });

  if (orgLoading) {
    return (
      <DashboardShell navigation={ESTATE_MANAGER_NAVIGATION} userRole="estate_manager" userName={userName}>
        <div className="space-y-6">
          <Skeleton className="h-10 w-full max-w-2xl" />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => <KpiSkeleton key={i} />)}
          </div>
          <PanelSkeleton tall />
        </div>
      </DashboardShell>
    );
  }

  if (!organization || !orgId) {
    return (
      <DashboardShell navigation={ESTATE_MANAGER_NAVIGATION} userRole="estate_manager" userName={userName}>
        <NoOrgState
          title="No organization yet"
          description="Create or link an organization to start managing an estate portfolio."
          actionLabel="Create organization"
          actionHref="/dashboard/estate-manager/organizations/new"
          secondaryLabel="Link organization"
          secondaryHref="/dashboard/estate-manager/invite-property-manager"
        />
      </DashboardShell>
    );
  }

  const financial = financialQuery.data;
  const canSelectProperty = Boolean(data && (
    data.permissions.canViewPortfolio || data.permissions.canViewOccupancy || data.permissions.canViewFinance ||
    data.permissions.canViewMaintenance || data.permissions.canViewInspections || data.permissions.canViewIncidents ||
    data.permissions.canViewActivity || data.permissions.canCreateWorkOrders
  ));
  const rentRow = financial?.revenueBreakdown.find((row) => row.label === 'Rental income');
  const serviceChargeRow = financial?.revenueBreakdown.find((row) => row.label === 'Service charges');
  const utilityRow = financial?.revenueBreakdown.find((row) => row.label === 'Utility recoveries');
  const syncStamp = syncedAt ?? (dataUpdatedAt ? new Date(dataUpdatedAt) : data?.generatedAt ?? null);
  const handleRefresh = async () => {
    const refreshes: Promise<unknown>[] = [refetch()];
    if (data?.permissions.canViewFinance && rangeIsValid) refreshes.push(financialQuery.refetch());
    await Promise.all(refreshes);
    setSyncedAt(new Date());
  };
  const occupancyRate = data?.fleet.occupancyRate ?? null;
  const now = new Date();
  const inSixtyDays = new Date(now.getTime() + 60 * 86400000);
  const expiringLeases = (data?.permissions.canViewLeases ? data.units : []).filter((unit) => {
    if (!unit.leaseEndDate || !['OCCUPIED', 'NOTICE_GIVEN'].includes(unit.occupancy)) return false;
    const endDate = new Date(unit.leaseEndDate);
    return endDate >= now && endDate <= inSixtyDays;
  });
  const alerts = [
    ...(data?.permissions.canViewFinance ? financial?.attention ?? [] : []).map((item) => ({
      id: `finance-${item.id}`,
      label: item.label,
      count: item.count,
      amount: item.amount,
      urgency: item.urgency,
      href: item.href,
    })),
    ...(data?.permissions.canViewMaintenance && data.workOrders.urgent > 0 ? [{
      id: 'urgent-work-orders', label: 'Urgent maintenance work orders', count: data.workOrders.urgent, amount: null, urgency: 'high' as const, href: data.permissions.canViewMaintenanceDetails ? '/dashboard/estate-manager/maintenance' : undefined,
    }] : []),
    ...(data?.permissions.canViewMaintenance && data.workOrders.overdue > 0 ? [{
      id: 'overdue-work-orders', label: 'Overdue work orders', count: data.workOrders.overdue, amount: null, urgency: 'high' as const, href: data.permissions.canViewMaintenanceDetails ? '/dashboard/estate-manager/maintenance' : undefined,
    }] : []),
    ...(data?.permissions.canViewIncidents && data.incidents.open > 0 ? [{
      id: 'open-incidents', label: 'Unresolved safety incidents', count: data.incidents.open, amount: null, urgency: 'high' as const, href: '/dashboard/estate-manager/portfolio',
    }] : []),
    ...(data?.permissions.canViewInspections && data.inspections.overdue > 0 ? [{
      id: 'overdue-inspections', label: 'Overdue inspections', count: data.inspections.overdue, amount: null, urgency: 'medium' as const, href: '/dashboard/estate-manager/portfolio?tab=buildings',
    }] : []),
    ...(expiringLeases.length > 0 ? [{
      id: 'ending-leases', label: 'Leases ending in the next 60 days', count: expiringLeases.length, amount: null, urgency: 'medium' as const, href: '/dashboard/estate-manager/agreements',
    }] : []),
  ].sort((a, b) => (a.urgency === 'high' ? 0 : a.urgency === 'medium' ? 1 : 2) - (b.urgency === 'high' ? 0 : b.urgency === 'medium' ? 1 : 2));

  const upcomingItems = [
    ...(data?.permissions.canViewInspections ? data.inspections.recent : []).flatMap((inspection) => inspection.scheduledFor && new Date(inspection.scheduledFor) >= now && !['completed', 'cancelled'].includes(inspection.status.toLowerCase())
      ? [{ id: `inspection-${inspection.id}`, title: inspection.title, date: inspection.scheduledFor, location: inspection.unit ? `${inspection.building.name} · ${inspection.unit.unitNumber}` : inspection.building.name, href: `/dashboard/estate-manager/portfolio/buildings/${inspection.building.id}` }]
      : []),
    ...(data?.units ?? []).flatMap((unit) => {
      const items: Array<{ id: string; title: string; date: string; location: string; href: string }> = [];
      if (data?.permissions.canViewMaintenance && unit.nextMaintenanceDate && new Date(unit.nextMaintenanceDate) >= now) {
        items.push({ id: `maintenance-${unit.id}`, title: 'Scheduled maintenance', date: unit.nextMaintenanceDate, location: `${unit.buildingName ?? unit.listing?.title ?? 'Property'} · ${unit.unitNumber}`, href: `/dashboard/estate-manager/units/${unit.id}` });
      }
      if (data?.permissions.canViewLeases && unit.leaseEndDate && new Date(unit.leaseEndDate) >= now && ['OCCUPIED', 'NOTICE_GIVEN'].includes(unit.occupancy)) {
        items.push({ id: `lease-${unit.id}`, title: unit.occupancy === 'NOTICE_GIVEN' ? 'Move-out / lease end' : 'Lease end', date: unit.leaseEndDate, location: `${unit.buildingName ?? unit.listing?.title ?? 'Property'} · ${unit.unitNumber}`, href: `/dashboard/estate-manager/units/${unit.id}` });
      }
      return items;
    }),
  ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()).slice(0, 6);

  const handleOrganizationChange = (nextId: string) => {
    const next = organizations.find((item) => item.id === nextId);
    if (next) {
      setOrganization(next);
      setPropertyId('');
    }
  };

  return (
    <DashboardShell navigation={ESTATE_MANAGER_NAVIGATION} userRole="estate_manager" userName={userName}>
      <div className="em-dashboard space-y-5">
        <header className="em-hero">
          <span className="em-kicker"><Building2 size={15} />{organization.name}</span>
          <h1>Estate overview</h1>
          <div className="em-actions">
            {data?.permissions.canCreateWorkOrders && <Button onClick={() => { setWorkOrderPriority('medium'); setShowWorkOrderForm(open => !open); }}>
              <Plus size={16} /> Create work order
            </Button>}
            {data?.permissions.canManagePortfolio && <Button variant={data.permissions.canCreateWorkOrders ? 'outline' : 'default'} asChild>
              <Link href="/dashboard/estate-manager/portfolio/buildings/new"><Building2 size={16} /> Add building</Link>
            </Button>}
            {(data?.permissions.canManagePortfolio || data?.permissions.canViewCommunications || data?.permissions.canCreateWorkOrders) &&
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button variant="outline">More actions <ChevronDown size={14} /></Button></DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  {data.permissions.canManagePortfolio && <DropdownMenuItem asChild><Link href="/dashboard/estate-manager/units/new"><Plus size={16} /> Add unit</Link></DropdownMenuItem>}
                  {data.permissions.canViewCommunications && <DropdownMenuItem asChild><Link href="/dashboard/estate-manager/messages"><Megaphone size={16} /> Resident messages</Link></DropdownMenuItem>}
                  {data.permissions.canCreateWorkOrders && <DropdownMenuItem onSelect={() => { setWorkOrderPriority('urgent'); setShowWorkOrderForm(true); }}><AlertTriangle size={16} /> Log urgent issue</DropdownMenuItem>}
                </DropdownMenuContent>
              </DropdownMenu>}
          </div>
        </header>

        <section className="em-report" aria-label="Dashboard filters">
          <button type="button" className="em-filter-toggle" aria-expanded={reportOpen} aria-controls="report-fields" onClick={() => setReportOpen(!reportOpen)}>
            <CalendarDays size={16} />
            <span>{data?.buildings.find(building => building.id === propertyId)?.name || 'All properties'}{data?.permissions.canViewFinance && ` · ${period.label}`}</span>
            <ChevronDown size={16} />
          </button>
          <div id="report-fields" className="em-report-fields" data-open={reportOpen}>
            <label className="text-xs font-medium" style={{ color: 'var(--muted-foreground)' }}>
              Workspace
              <select className="mt-1 h-10 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary" value={orgId} onChange={(event) => handleOrganizationChange(event.target.value)} disabled={organizations.length < 2}>
                {organizations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            {canSelectProperty && <label className="text-xs font-medium" style={{ color: 'var(--muted-foreground)' }}>
                Property / building
                <select className="mt-1 h-10 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary" value={propertyId} onChange={(event) => setPropertyId(event.target.value)}>
                  <option value="">All properties</option>
                  {(data?.buildings ?? []).map((building) => <option key={building.id} value={building.id}>{building.name}</option>)}
                </select>
              </label>}
            {data?.permissions.canViewFinance && <label className="text-xs font-medium" style={{ color: 'var(--muted-foreground)' }}>
              Reporting period
              <select className="mt-1 h-10 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary" value={rangePreset} onChange={(event) => setRangePreset(event.target.value as RangePreset)}>
                <option value="today">Today</option>
                <option value="week">This week</option>
                <option value="month">This month</option>
                <option value="quarter">This quarter</option>
                <option value="year">This year</option>
                <option value="custom">Custom range</option>
              </select>
            </label>}
            {data?.permissions.canViewFinance && rangePreset === 'custom' ? (
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs font-medium" style={{ color: 'var(--muted-foreground)' }}>
                  From
                  <input type="date" className="mt-1 h-10 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary" value={customFrom} onChange={(event) => setCustomFrom(event.target.value)} aria-label="Custom date range start" />
                </label>
                <label className="text-xs font-medium" style={{ color: 'var(--muted-foreground)' }}>
                  To
                  <input type="date" className="mt-1 h-10 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary" value={customTo} onChange={(event) => setCustomTo(event.target.value)} aria-label="Custom date range end" />
                </label>
              </div>
            ) : (
              <div className="flex items-end justify-between gap-3 pb-1 text-xs">
                <span style={{ color: 'var(--muted-foreground)' }}>Updated {formatRelativeAge(syncStamp)}</span>
                <Button type="button" variant="outline" size="sm" onClick={handleRefresh} disabled={!rangeIsValid || isFetching || financialQuery.isFetching} className="gap-1.5">
                  <RefreshCw className={`h-3.5 w-3.5 ${isFetching || financialQuery.isFetching ? 'animate-spin' : ''}`} /> Refresh
                </Button>
              </div>
            )}
          </div>
          {data?.permissions.canViewFinance && rangePreset === 'custom' && (
            <div className="flex items-center justify-between gap-3 text-xs xl:min-w-52">
              <span style={{ color: 'var(--muted-foreground)' }}>Updated {formatRelativeAge(syncStamp)}</span>
              <Button type="button" variant="outline" size="sm" onClick={handleRefresh} disabled={!rangeIsValid || isFetching || financialQuery.isFetching} className="gap-1.5">
                <RefreshCw className={`h-3.5 w-3.5 ${isFetching || financialQuery.isFetching ? 'animate-spin' : ''}`} /> Refresh
              </Button>
            </div>
          )}
          {!rangeIsValid && <p className="text-xs text-destructive" role="alert">Choose a start date on or before the end date.</p>}
        </section>

        {showWorkOrderForm && data?.permissions.canCreateWorkOrders && (
          <QuickWorkOrderForm
            key={`${orgId}-${workOrderPriority}`}
            orgId={orgId}
            buildings={propertyId ? data.buildings.filter((building) => building.id === propertyId) : data.buildings}
            units={data.units}
            initialPriority={workOrderPriority}
            onCancel={() => setShowWorkOrderForm(false)}
            onCreated={() => { setShowWorkOrderForm(false); void refetch(); }}
          />
        )}

        {error ? (
          <ErrorState message={(error as Error).message ?? 'Unknown error'} onRetry={() => refetch()} />
        ) : isLoading || !data ? (
          <>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => <KpiSkeleton key={i} />)}
            </div>
            <PanelSkeleton tall />
          </>
        ) : (
          <>
            {data.permissions.canViewBusinessVerification && <BusinessVerificationBanner orgId={orgId} isVerified={Boolean(organization.verified)} />}

            <section className="em-kpis" aria-label="Portfolio summary">
              <KpiCard
                icon={Building2}
                badge={!data.permissions.canViewPortfolio ? 'Restricted' : (data.fleet.totalUnits ?? 0) > 0 ? 'Portfolio active' : 'Setup needed'}
                badgeTone={!data.permissions.canViewPortfolio ? 'muted' : (data.fleet.totalUnits ?? 0) > 0 ? 'success' : 'muted'}
                label="Portfolio"
                value={!data.permissions.canViewPortfolio ? 'Restricted' : String(data.fleet.totalUnits ?? 0)}
                valueSuffix={!data.permissions.canViewPortfolio ? 'Ask the workspace owner' : 'managed units'}
                footerLeft="Estates / buildings"
                footerRight={data.permissions.canViewPortfolio ? `${data.fleet.estateCount ?? 0} / ${data.fleet.buildingCount ?? 0}` : 'Restricted'}
                href={data.permissions.canViewPortfolio ? '/dashboard/estate-manager/portfolio' : undefined}
                detailRows={data.permissions.canViewPortfolio ? [
                  { label: 'Residential units', value: String(data.fleet.residentialUnits ?? 0) },
                  { label: 'Commercial units', value: String(data.fleet.commercialUnits ?? 0) },
                ] : []}
              />
              <KpiCard
                icon={ChartPie}
                badge={!data.permissions.canViewOccupancy ? 'Restricted' : occupancyRate === null ? 'No units registered' : 'Current occupancy'}
                badgeTone={!data.permissions.canViewOccupancy || occupancyRate === null ? 'muted' : occupancyRate >= 80 ? 'success' : 'warn'}
                label="Occupancy"
                value={!data.permissions.canViewOccupancy ? 'Restricted' : occupancyRate === null ? 'N/A' : `${occupancyRate}%`}
                valueSuffix={!data.permissions.canViewOccupancy ? 'Ask the workspace owner' : occupancyRate === null ? 'Add units to calculate' : `${data.fleet.occupiedUnits ?? 0} occupied`}
                footerLeft="Vacant / unavailable"
                footerRight={data.permissions.canViewOccupancy ? `${data.fleet.vacantUnits ?? 0} / ${data.fleet.unavailableUnits ?? 0}` : 'Restricted'}
                footerRightTone={data.permissions.canViewOccupancy && (data.fleet.vacantUnits ?? 0) > 0 ? 'warn' : 'success'}
                href={data.permissions.canViewOccupancy ? '/dashboard/estate-manager/portfolio/analytics' : undefined}
                progress={data.permissions.canViewOccupancy ? occupancyRate : null}
                detailRows={data.permissions.canViewOccupancy ? [
                  { label: 'Under maintenance', value: data.permissions.canViewMaintenance ? String(data.fleet.maintenanceUnits ?? 0) : 'Restricted' },
                  { label: 'Notice given', value: String(data.fleet.noticeUnits ?? 0) },
                ] : []}
              />
              <KpiCard
                icon={Receipt}
                badge={!data.permissions.canViewFinance ? 'Restricted' : financialQuery.isLoading ? 'Loading report' : financial?.hasActivity ? formatPercentChange(financial.kpis.change?.collected) ?? period.label : 'No records in range'}
                badgeTone={!data.permissions.canViewFinance || !financial?.hasActivity ? 'muted' : (financial.kpis.change?.collected ?? 0) < 0 ? 'warn' : 'primary'}
                label="Collections"
                value={!data.permissions.canViewFinance ? 'Restricted' : financial?.hasActivity ? compactNgn(financial.kpis.collected) : 'N/A'}
                valueSuffix={!data.permissions.canViewFinance ? 'Ask the workspace owner' : financial?.hasActivity ? 'collected' : 'No financial records'}
                footerLeft={data.permissions.canViewFinance ? 'Collection rate' : 'Financial access'}
                footerRight={!data.permissions.canViewFinance ? 'Restricted' : financial?.kpis.collectionRate === null || financial?.kpis.collectionRate === undefined ? 'N/A' : `${financial.kpis.collectionRate}%`}
                footerRightTone={data.permissions.canViewFinance && financial?.kpis.collectionRate !== null && financial?.kpis.collectionRate !== undefined && financial.kpis.collectionRate >= 90 ? 'success' : 'warn'}
                href={data.permissions.canViewFinance ? '/dashboard/estate-manager/financials' : undefined}
                detailRows={data.permissions.canViewFinance ? [
                  { label: 'Rent collected', value: rentRow ? compactNgn(rentRow.collected) : financial?.hasActivity ? '₦0' : 'N/A' },
                  { label: 'Outstanding rent', value: rentRow ? compactNgn(rentRow.outstanding) : financial?.hasActivity ? '₦0' : 'N/A' },
                  { label: 'Service charges collected', value: serviceChargeRow ? compactNgn(serviceChargeRow.collected) : financial?.hasActivity ? '₦0' : 'N/A' },
                  { label: 'Outstanding service charges', value: serviceChargeRow ? compactNgn(serviceChargeRow.outstanding) : financial?.hasActivity ? '₦0' : 'N/A' },
                ] : []}
              />
              <KpiCard
                icon={Wrench}
                badge={!data.permissions.canViewMaintenance ? 'Restricted' : data.workOrders.urgent > 0 ? `${data.workOrders.urgent} urgent` : data.workOrders.open > 0 ? 'Open requests' : 'No open work orders'}
                badgeTone={!data.permissions.canViewMaintenance ? 'muted' : data.workOrders.urgent > 0 ? 'danger' : data.workOrders.open > 0 ? 'warn' : 'muted'}
                label="Maintenance"
                value={data.permissions.canViewMaintenance ? String(data.workOrders.open) : 'Restricted'}
                valueSuffix={data.permissions.canViewMaintenance ? 'open work orders' : 'Ask the workspace owner'}
                footerLeft="Overdue / critical"
                footerRight={data.permissions.canViewMaintenance ? `${data.workOrders.overdue} / ${data.workOrders.urgent}` : 'Restricted'}
                footerRightTone={data.permissions.canViewMaintenance && data.workOrders.overdue + data.workOrders.urgent > 0 ? 'danger' : 'success'}
                href={data.permissions.canViewMaintenance ? '/dashboard/estate-manager/maintenance' : undefined}
                detailRows={data.permissions.canViewMaintenance ? [
                  { label: 'New requests', value: String(data.workOrders.new) },
                  { label: 'In progress', value: String(data.workOrders.inProgress) },
                ] : []}
              />
            </section>

            <section className={`${PANEL} p-5`} data-clear={!alerts.length && !financialQuery.isError} aria-labelledby="attention-title">
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <h2 id="attention-title" className="text-lg font-semibold" style={{ color: 'var(--text)' }}>Attention required</h2>
                  <p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>Operational and financial exceptions from the selected workspace and property.</p>
                </div>
                {alerts.length > 0 && <Pill label={`${alerts.length} items`} tone="warn" />}
              </div>
              {financialQuery.isError && <p className="mb-3 rounded-md bg-destructive/5 px-3 py-2 text-xs text-destructive" role="alert">Financial alerts could not be loaded. Retry the financial report to refresh receivables and payment issues.</p>}
              {alerts.length === 0 ? (
                <div className="flex items-center gap-2 rounded-md bg-emerald-50/70 px-3 py-3 text-sm text-emerald-900 dark:bg-emerald-500/5 dark:text-emerald-200">
                  <CircleCheck className="h-4 w-4 shrink-0" />
                  {data.permissions.canViewFinance || data.permissions.canViewMaintenance || data.permissions.canViewInspections || data.permissions.canViewIncidents || data.permissions.canViewLeases
                    ? 'No issues need your attention.'
                    : 'Exception details are restricted for this workspace role.'}
                </div>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {alerts.slice(0, 9).map((alert) => {
                    const content = <>
                      <span className="flex min-w-0 items-start gap-2.5">
                        <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${alert.urgency === 'high' ? 'text-destructive' : 'text-amber-700 dark:text-amber-300'}`} />
                        <span className="min-w-0">
                          <span className="block text-sm font-medium" style={{ color: 'var(--text)' }}>{alert.label}</span>
                          <span className="mt-1 block text-xs" style={{ color: 'var(--muted-foreground)' }}>{alert.count} record{alert.count === 1 ? '' : 's'}{alert.amount !== null ? ` · ${ngn(alert.amount)}` : ''}</span>
                        </span>
                      </span>
                      {alert.href && <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />}
                    </>;
                    const className = `flex items-start justify-between gap-3 rounded-md border border-border/70 bg-background p-3 ${alert.href ? 'transition-colors hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary' : ''}`;
                    return alert.href
                      ? <Link key={alert.id} href={alert.href} className={className}>{content}</Link>
                      : <div key={alert.id} className={className}>{content}</div>;
                  })}
                </div>
              )}
            </section>

            <section className="grid gap-4 xl:grid-cols-12" aria-label="Portfolio and financial performance">
              <div className={`${PANEL} p-5 xl:col-span-5`}>
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold" style={{ color: 'var(--text)' }}>{data.estates.length ? 'Occupancy by estate' : 'Unit occupancy'}</h2>
                    <p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>Current unit status across the selected property scope.</p>
                  </div>
                  {data.permissions.canViewPortfolio && <Button asChild variant="ghost" size="sm" className="gap-1">
                    <Link href="/dashboard/estate-manager/portfolio">Portfolio <ArrowRight className="h-3.5 w-3.5" /></Link>
                  </Button>}
                </div>
                {!data.permissions.canViewOccupancy ? (
                  <p className="rounded-md bg-surface-container-low p-3 text-sm" style={{ color: 'var(--muted-foreground)' }}>Occupancy details are restricted for this workspace role.</p>
                ) : data.estates.length === 0 && (data.fleet.totalUnits ?? 0) > 0 ? (
                  <div className="em-occupancy">
                    <div>
                      <svg className="em-ring" viewBox="0 0 40 40" aria-hidden>
                        <circle cx="20" cy="20" r="16" pathLength="100" />
                        <circle cx="20" cy="20" r="16" pathLength="100" strokeDasharray={`${occupancyRate ?? 0} 100`} />
                      </svg>
                      <strong>{occupancyRate === null ? '—' : `${occupancyRate}%`}</strong>
                    </div>
                    <dl>{[['Occupied',data.fleet.occupiedUnits], ['Vacant',data.fleet.vacantUnits], ['Unavailable',data.fleet.unavailableUnits]].map(([label, count]) =>
                      <div key={label}><dt>{label}</dt><dd>{count ?? '—'}</dd></div>
                    )}</dl>
                  </div>
                ) : data.estates.length === 0 ? (
                  <EmptyPanel icon={Building2} title="Your portfolio is not configured yet" description="Add properties and units to start tracking occupancy and tenancy." action={{ label: 'Add a property', href: '/dashboard/estate-manager/portfolio/buildings/new' }} />
                ) : (
                  <div className="divide-y divide-border/70">
                    {data.estates.map((estate) => {
                      const rate = estate.unitCount > 0 ? Math.round((estate.occupiedCount / estate.unitCount) * 100) : null;
                      return (
                        <div key={estate.id} className="py-3 first:pt-0 last:pb-0">
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold" style={{ color: 'var(--text)' }}>{estate.name}</p>
                              <p className="mt-0.5 truncate text-xs" style={{ color: 'var(--muted-foreground)' }}>{estate.address ?? 'Address not recorded'}</p>
                            </div>
                            <span className="shrink-0 text-sm font-semibold tabular-nums" style={{ color: 'var(--text)' }}>{rate === null ? 'N/A' : `${rate}%`}</span>
                          </div>
                          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-container-high" role="meter" aria-label={`${estate.name} occupancy`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={rate ?? 0}>
                            {rate !== null && <div className="h-full rounded-full bg-primary" style={{ width: `${rate}%` }} />}
                          </div>
                          <p className="mt-1.5 text-[11px]" style={{ color: 'var(--muted-foreground)' }}>{estate.occupiedCount} of {estate.unitCount} units occupied · {data.permissions.canViewMaintenance ? `${estate.openTickets ?? 0} open work orders` : 'Maintenance details restricted'}</p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className={`${PANEL} p-5 xl:col-span-7`}>
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold" style={{ color: 'var(--text)' }}>Financial performance</h2>
                    <p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>{period.label} · Billed income and collected payments from recorded invoices and transactions.</p>
                  </div>
                  <Button asChild variant="ghost" size="sm" className="gap-1">
                    <Link href="/dashboard/estate-manager/financials">Open financial reports <ArrowRight className="h-3.5 w-3.5" /></Link>
                  </Button>
                </div>
                {!data.permissions.canViewFinance ? (
                  <p className="rounded-md bg-surface-container-low p-4 text-sm" style={{ color: 'var(--muted-foreground)' }}>Financial reporting is restricted for this workspace role. Ask the organization owner to grant financial visibility.</p>
                ) : financialQuery.isError ? (
                  <ErrorState message={financialQuery.error instanceof Error ? financialQuery.error.message : 'Could not load financial data.'} onRetry={() => financialQuery.refetch()} />
                ) : financialQuery.isLoading || !financial ? (
                  <div className="space-y-4" aria-busy="true"><Skeleton className="h-4 w-36" /><Skeleton className="h-36 w-full" /></div>
                ) : (
                  <>
                    <FinancialTrendChart months={financial.monthlyTrend} />
                    <div className="mt-5 grid gap-2 sm:grid-cols-3">
                      {[
                        { label: 'Rental income', row: rentRow },
                        { label: 'Service charges', row: serviceChargeRow },
                        { label: 'Utility recoveries', row: utilityRow },
                      ].map(({ label, row }) => (
                        <div key={label} className="rounded-md bg-surface-container-low/70 p-3">
                          <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>{label}</p>
                          <p className="mt-1 text-sm font-semibold tabular-nums" style={{ color: 'var(--text)' }}>{row ? compactNgn(row.collected) : financial.hasActivity ? '₦0' : 'N/A'}</p>
                          <p className="mt-1 text-[11px]" style={{ color: 'var(--muted-foreground)' }}>of {row ? compactNgn(row.billed) : financial.hasActivity ? '₦0 billed' : 'no records'}</p>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 flex flex-wrap justify-between gap-2 border-t border-border/70 pt-3 text-xs">
                      <span style={{ color: 'var(--muted-foreground)' }}>Outstanding receivables <strong className="ml-1 tabular-nums" style={{ color: 'var(--text)' }}>{financial.hasActivity ? compactNgn(financial.kpis.receivables) : 'N/A'}</strong></span>
                      <span style={{ color: 'var(--muted-foreground)' }}>Operating expense detail is not available in this dashboard feed.</span>
                    </div>
                  </>
                )}
              </div>
            </section>

            <section className="grid gap-4 xl:grid-cols-12" aria-label="Estate operations">
              <div className="xl:col-span-5"><MaintenancePanel data={data} /></div>
              <div className={`${PANEL} p-5 xl:col-span-4`}>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold" style={{ color: 'var(--text)' }}>Safety and inspections</h2>
                    <p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>Open incidents and recorded building inspections.</p>
                  </div>
                  <ShieldCheck className="h-5 w-5 text-primary" />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-md bg-surface-container-low p-3"><p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>Open incidents</p><p className="mt-1 text-xl font-semibold tabular-nums" style={{ color: 'var(--text)' }}>{data.permissions.canViewIncidents ? data.incidents.open : '—'}</p></div>
                  <div className="rounded-md bg-surface-container-low p-3"><p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>Inspections overdue</p><p className="mt-1 text-xl font-semibold tabular-nums" style={{ color: 'var(--text)' }}>{data.permissions.canViewInspections ? data.inspections.overdue : '—'}</p></div>
                  <div className="rounded-md bg-surface-container-low p-3"><p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>Due in 30 days</p><p className="mt-1 text-xl font-semibold tabular-nums" style={{ color: 'var(--text)' }}>{data.permissions.canViewInspections ? data.inspections.upcoming : '—'}</p></div>
                </div>
                {data.permissions.canViewIncidents && data.incidents.recent.length > 0 ? (
                  <ul className="mt-4 divide-y divide-border/70">
                    {data.incidents.recent.slice(0, 3).map((incident) => (
                      <li key={incident.id} className="flex items-center justify-between gap-3 py-2.5">
                        <div className="min-w-0"><p className="truncate text-sm font-medium" style={{ color: 'var(--text)' }}>{titleize(incident.category)} incident</p><p className="mt-0.5 text-xs" style={{ color: 'var(--muted-foreground)' }}>{incident.reference}{incident.unit ? ` · ${incident.unit.buildingName ?? ''} ${incident.unit.unitNumber}` : ''}</p></div>
                        <Pill label={titleize(incident.status)} tone={['resolved', 'closed'].includes(incident.status.toLowerCase()) ? 'success' : 'warn'} />
                      </li>
                    ))}
                  </ul>
                ) : data.permissions.canViewIncidents ? (
                  <p className="mt-4 rounded-md bg-surface-container-low p-3 text-xs" style={{ color: 'var(--muted-foreground)' }}>No facility incident records are linked to this portfolio.</p>
                ) : (
                  <p className="mt-4 rounded-md bg-surface-container-low p-3 text-xs" style={{ color: 'var(--muted-foreground)' }}>Incident records are restricted for this workspace role.</p>
                )}
                {data.permissions.canViewInspections && <Button asChild variant="outline" size="sm" className="mt-4 w-full gap-1">
                  <Link href="/dashboard/estate-manager/portfolio?tab=buildings">Review inspections <ArrowRight className="h-3.5 w-3.5" /></Link>
                </Button>}
              </div>
              <div className={`${PANEL} p-5 xl:col-span-3`}>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold" style={{ color: 'var(--text)' }}>Resident services</h2>
                    <p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>Tenancy and resident records currently linked to units.</p>
                  </div>
                  {data.permissions.canViewTenants && <Button asChild variant="ghost" size="sm"><Link href="/dashboard/estate-manager/tenants" aria-label="View tenants"><ArrowRight className="h-4 w-4" /></Link></Button>}
                </div>
                {data.permissions.canViewTenants ? <>
                  <p className="text-3xl font-semibold tabular-nums" style={{ color: 'var(--text)' }}>{data.units.filter((unit) => unit.currentTenant).length}</p>
                  <p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>Active tenant assignments</p>
                </> : <p className="rounded-md bg-surface-container-low p-3 text-sm" style={{ color: 'var(--muted-foreground)' }}>Resident records are restricted for this workspace role.</p>}
                {data.permissions.canViewLeases && <div className="mt-4 rounded-md bg-surface-container-low p-3">
                  <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>Leases ending in 60 days</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums" style={{ color: 'var(--text)' }}>{expiringLeases.length}</p>
                </div>}
                {data.permissions.canViewTenants && <Button asChild variant="outline" size="sm" className="mt-4 w-full gap-1"><Link href="/dashboard/estate-manager/tenants">Open resident directory <ArrowRight className="h-3.5 w-3.5" /></Link></Button>}
              </div>
            </section>

            {data.permissions.canViewShortletOperations && data.shortlets && <section className={`${PANEL} p-5`} aria-label="Shortlet operations">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-accent"><CalendarDays className="h-4 w-4" aria-hidden="true" /></span>
                  <div>
                    <h2 className="text-base font-semibold" style={{ color: 'var(--text)' }}>Shortlet operations</h2>
                    <p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>Guest reservations and turnovers stay separate from tenancy operations.</p>
                  </div>
                </div>
                <Button asChild variant="ghost" size="sm" className="gap-1"><Link href="/dashboard/estate-manager/shortlets">Open shortlet workspace <ArrowRight className="h-3.5 w-3.5" /></Link></Button>
              </div>
              {data.shortlets.propertyCount === 0 ? (
                <EmptyPanel icon={CalendarDays} title="No shortlet properties linked" description="Shortlet activity will appear here when this workspace has assigned shortlet properties." action={{ label: 'Review shortlet properties', href: '/dashboard/estate-manager/shortlets/properties' }} />
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
                  {[
                    { label: 'Properties', value: data.shortlets.propertyCount, detail: 'Assigned shortlet listings', href: '/dashboard/estate-manager/shortlets/properties' },
                    { label: 'Upcoming stays', value: data.shortlets.upcomingReservations, detail: 'Check-in within 7 days', href: '/dashboard/estate-manager/shortlets/reservations' },
                    { label: 'Pending reservations', value: data.shortlets.pendingReservations, detail: 'Awaiting review', href: '/dashboard/estate-manager/shortlets/reservations' },
                    { label: 'Arrivals today', value: data.shortlets.arrivalsToday, detail: 'Guest check-ins', href: '/dashboard/estate-manager/shortlets/calendar' },
                    { label: 'Departures today', value: data.shortlets.departuresToday, detail: 'Guest check-outs', href: '/dashboard/estate-manager/shortlets/calendar' },
                    { label: 'Turnovers to finish', value: data.shortlets.openTurnovers, detail: 'Open housekeeping tasks', href: '/dashboard/estate-manager/shortlets/operations' },
                  ].map((metric) => (
                    <Link key={metric.label} href={metric.href} className="rounded-lg border border-border/70 bg-surface-container-low/50 p-4 transition-colors hover:border-primary/50 hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                      <p className="text-xs font-medium" style={{ color: 'var(--muted-foreground)' }}>{metric.label}</p>
                      <p className="mt-2 text-2xl font-semibold tabular-nums" style={{ color: 'var(--text)' }}>{metric.value}</p>
                      <p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>{metric.detail}</p>
                    </Link>
                  ))}
                </div>
              )}
            </section>}

            <section className="grid gap-4 lg:grid-cols-2" aria-label="Upcoming operations and activity">
              <div className={`${PANEL} p-5`}>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div><h2 className="text-base font-semibold" style={{ color: 'var(--text)' }}>Upcoming operations</h2><p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>Recorded inspections, maintenance dates and tenancy deadlines.</p></div>
                  <CalendarDays className="h-5 w-5 text-primary" />
                </div>
                {upcomingItems.length === 0 ? (
                  <EmptyPanel icon={CalendarDays} title={data.permissions.canViewInspections || data.permissions.canViewMaintenance || data.permissions.canViewLeases ? 'No scheduled operations' : 'Schedule details restricted'} description={data.permissions.canViewInspections || data.permissions.canViewMaintenance || data.permissions.canViewLeases ? 'Recorded inspection, maintenance and tenancy dates will appear here.' : 'Your workspace role does not include access to schedule records.'} />
                ) : (
                  <ul className="divide-y divide-border/70">
                    {upcomingItems.map((item) => (
                      <li key={item.id}>
                        <Link href={item.href} className="flex items-center justify-between gap-3 py-3 transition-colors hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                          <span className="flex min-w-0 items-start gap-2.5"><Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><span className="min-w-0"><span className="block truncate text-sm font-medium" style={{ color: 'var(--text)' }}>{item.title}</span><span className="mt-0.5 block truncate text-xs" style={{ color: 'var(--muted-foreground)' }}>{item.location}</span></span></span>
                          <time className="shrink-0 text-xs tabular-nums" dateTime={item.date} style={{ color: 'var(--muted-foreground)' }}>{formatDate(item.date)}</time>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className={`${PANEL} p-5`}>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div><h2 className="text-base font-semibold" style={{ color: 'var(--text)' }}>Recent building activity</h2><p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>Latest activity recorded against managed buildings.</p></div>
                  <Activity className="h-5 w-5 text-primary" />
                </div>
                {!data.permissions.canViewActivity ? (
                  <p className="rounded-md bg-surface-container-low p-4 text-sm" style={{ color: 'var(--muted-foreground)' }}>Activity details are restricted for this workspace role.</p>
                ) : data.activity.length === 0 ? (
                  <EmptyPanel icon={Activity} title="No activity has been logged" description="Building updates recorded by the operations workflow will appear here." />
                ) : (
                  <ol className="divide-y divide-border/70">
                    {data.activity.slice(0, 8).map((event) => (
                      <li key={event.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />
                        <div className="min-w-0 flex-1">
                          <Link href={`/dashboard/estate-manager/portfolio/buildings/${event.building.id}`} className="text-sm font-medium hover:underline" style={{ color: 'var(--text)' }}>{event.summary}</Link>
                          <p className="mt-0.5 truncate text-xs" style={{ color: 'var(--muted-foreground)' }}>{event.building.name} · {event.actorName ?? 'Team member'} · {formatDate(event.createdAt)}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </section>

            {(data.permissions.canViewPortfolio || data.permissions.canViewTenants || data.permissions.canViewLeases || data.permissions.canViewMaintenanceDetails || data.permissions.canCreateWorkOrders) && <section className={`${PANEL} p-5`}>
              <UnitsTable
                units={data.units}
                overdueUnitIds={new Set(data.units.filter((unit) => unit.listing?.id && data.overdueCharges.some((charge) => charge.listing?.id === unit.listing?.id)).map((unit) => unit.id))}
                canViewFinance={data.permissions.canViewFinance}
                canViewTenants={data.permissions.canViewTenants}
                canViewOccupancy={data.permissions.canViewOccupancy}
                canViewMaintenance={data.permissions.canViewMaintenance}
                canViewMaintenanceDetails={data.permissions.canViewMaintenanceDetails}
              />
            </section>}

            {data.permissions.canViewFinance && <section className={`${PANEL} p-5`}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div><h2 className="text-base font-semibold" style={{ color: 'var(--text)' }}>Latest service charge cycles</h2><p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>Recorded billing and payment status. These are service charges, not escrow balances.</p></div>
                <Button asChild variant="ghost" size="sm" className="gap-1"><Link href="/dashboard/estate-manager/service-charges">Open service charges <ArrowRight className="h-3.5 w-3.5" /></Link></Button>
              </div>
              {data.recentCharges.length === 0 ? (
                <EmptyPanel icon={Receipt} title="No service charge records yet" description="Service charge cycles will appear once a billing record is created." action={{ label: 'Open service charges', href: '/dashboard/estate-manager/service-charges' }} />
              ) : (
                <div className="overflow-x-auto">
                  <table className="em-charges w-full text-left text-sm">
                    <thead><tr className="border-b border-border bg-surface-container-low text-xs" style={{ color: 'var(--muted-foreground)' }}><th scope="col" className="px-3 py-3 font-medium">Cycle</th><th scope="col" className="px-3 py-3 font-medium">Property</th><th scope="col" className="px-3 py-3 font-medium">Amount</th><th scope="col" className="px-3 py-3 font-medium">Status</th><th scope="col" className="px-3 py-3 font-medium">Due date</th></tr></thead>
                    <tbody className="divide-y divide-border/70">
                      {data.recentCharges.map((charge) => (
                        <tr key={charge.id} className="hover:bg-surface-container-low/60">
                          <td className="whitespace-nowrap px-3 py-3 text-xs font-medium" style={{ color: 'var(--text)' }}>{charge.period}</td>
                          <td className="px-3 py-3 text-xs" style={{ color: 'var(--muted-foreground)' }}>{charge.listing?.title ?? '—'}</td>
                          <td className="whitespace-nowrap px-3 py-3 text-xs font-semibold tabular-nums" style={{ color: 'var(--text)' }}>{ngn(charge.amount)}</td>
                          <td className="px-3 py-3"><Pill label={titleize(charge.status)} tone={CHARGE_STATUS_TONE[charge.status] ?? 'muted'} /></td>
                          <td className="whitespace-nowrap px-3 py-3 text-xs" style={{ color: 'var(--muted-foreground)' }}>{formatDate(charge.dueDate)}{charge.paidAt ? ` · Paid ${formatDate(charge.paidAt)}` : ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>}
          </>
        )}
      </div>
    </DashboardShell>
  );
}
