'use client';

import { useLocale, useTranslations } from 'next-intl';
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
import AnimatedContent from '@/components/react-bits/AnimatedContent';
import BlurText from '@/components/react-bits/BlurText';

// ─── Design tokens ───────────────────────────────────────────────────────────
// Estate-manager theme: Sovereign (#006c49 / --accent), elevated surfaces.
const ACCENT = 'var(--accent)';
const SUCCESS = 'var(--sovereign)';
const WARN = '#f59e0b';
const DANGER = 'var(--destructive)';

const CARD = 'glass-card';
const PANEL = 'glass-card';

// ─── Formatting helpers ──────────────────────────────────────────────────────
function ngn(amount: number, locale: string): string {
  return `₦${Math.round(amount).toLocaleString(locale)}`;
}

function compactNgn(amount: number): string {
  if (amount >= 1e9) return `₦${(amount / 1e9).toFixed(2)}B`;
  if (amount >= 1e6) return `₦${(amount / 1e6).toFixed(2)}M`;
  if (amount >= 1e3) return `₦${(amount / 1e3).toFixed(1)}k`;
  return `₦${Math.round(amount)}`;
}

function formatDate(value: string | null | undefined, locale: string): string {
  if (!value) return '—';
  return new Date(value).toLocaleDateString(locale, {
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

function periodForPreset(preset: RangePreset, customFrom: string, customTo: string, copyText: ReturnType<typeof useTranslations<never>>) {
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  let from = new Date(start);
  let label = copyText('common.today');

  if (preset === 'week') {
    from.setDate(from.getDate() - ((from.getDay() + 6) % 7));
    label = copyText('events.thisWeek');
  } else if (preset === 'month') {
    from = new Date(start.getFullYear(), start.getMonth(), 1);
    label = copyText('workspace.thisMonth');
  } else if (preset === 'quarter') {
    from = new Date(start.getFullYear(), Math.floor(start.getMonth() / 3) * 3, 1);
    label = copyText('estateOverview.thisQuarter');
  } else if (preset === 'year') {
    from = new Date(start.getFullYear(), 0, 1);
    label = copyText('estateOverview.thisYear');
  } else if (preset === 'custom') {
    from = customFrom ? new Date(`${customFrom}T00:00:00`) : new Date(start.getFullYear(), start.getMonth(), 1);
    label = copyText('estateOverview.customRange');
  }

  const to = preset === 'custom' && customTo ? new Date(`${customTo}T00:00:00`) : start;
  return { from: dateInputValue(from), to: dateInputValue(to), label };
}

function formatPercentChange(value: number | null | undefined, copyText: ReturnType<typeof useTranslations<never>>) {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  const rounded = Math.abs(value) < 10 ? value.toFixed(1) : Math.round(value).toString();
  return copyText('estateOverview.valueVsPriorPeriod', { value: (value > 0 ? '+' : '') + rounded });
}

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
  const copyText = useTranslations();

  return (
    <div className={`${PANEL} p-8 text-center space-y-3`}>
      <ShieldAlert className="mx-auto h-8 w-8" style={{ color: DANGER }} />
      <p className="text-sm font-semibold" style={{ color: 'var(--text)' }}>
        {copyText('estateOverview.couldNotLoadOperationsData')}
      </p>
      <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
        {message}
      </p>
      <Button variant="outline" size="sm" onClick={onRetry} className="gap-2">
        <RefreshCw className="h-3.5 w-3.5" /> {copyText('common.retry')}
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
  const copyText = useTranslations();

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
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-container-high" role="meter" aria-label={copyText('workspace.occupancyRate')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={safeProgress}>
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
  const copyText = useTranslations();
  const locale = useLocale() + '-NG';
  const TYPE_LABELS: Record<string, string> = {
    apartment: copyText('common.apartment'),
    house: copyText('common.house'),
    duplex: copyText('estateOverview.duplex'),
    land: copyText('navigation.land'),
    office: copyText('estateOverview.office'),
    shop: copyText('estateOverview.shop'),
    warehouse: copyText('estateOverview.warehouse'),
  };

  const [filter, setFilter] = useState<UnitFilter>('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const tabs: Array<{ key: UnitFilter; label: string }> = [
    { key: 'all', label: copyText('estateOverview.allUnitsValue', { value: units.length }) },
    ...(canViewFinance ? [{ key: 'overdue' as const, label: copyText('estateOverview.overdueValue', { value: units.filter((u) => overdueUnitIds.has(u.id)).length }) }] : []),
    ...(canViewMaintenance ? [{ key: 'maintenance' as const, label: copyText('estateOverview.maintenanceValue', { value: units.filter((u) => u.status === 'MAINTENANCE').length }) }] : []),
    ...(canViewOccupancy ? [{ key: 'vacant' as const, label: copyText('estateOverview.vacantValue', { value: units.filter((u) => u.occupancy === 'VACANT').length }) }] : []),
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
            {copyText('estateOverview.propertiesAndUnits')}
          </h2>
          <p className="text-sm" style={{ color: 'var(--muted-foreground)' }}>
            {copyText('estateOverview.currentUnitRecordsAndTheOperationalDetailsAvailableTo')}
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
              placeholder={copyText('estateOverview.searchUnitResidentEstate')}
              className="h-9 w-full pl-9 text-xs sm:w-56"
            />
          </div>
        </div>
      </div>

      {/* Table */}
      {pageRows.length === 0 ? (
        <EmptyPanel
          icon={Building2}
          title={units.length === 0 ? copyText('estateOverview.noUnitsRegisteredYet') : copyText('estateOverview.noUnitsMatchTheseFilters')}
          description={
            units.length === 0
              ? copyText('estateOverview.registerUnitsToTrackOccupancyServiceChargesAndMaintenance')
              : copyText('estateOverview.tryADifferentFilterOrClearYourSearch')
          }
          action={units.length === 0 ? { label: copyText('estateOverview.addUnitsAction'), href: '/dashboard/estate-manager/units' } : undefined}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="em-table w-full text-left">
            <thead>
              <tr className="bg-surface-elevated text-[11px] font-semibold " style={{ color: 'var(--muted-foreground)' }}>
                <th className="px-4 py-3.5">{copyText('estateOverview.unitResident')}</th>
                <th className="px-4 py-3.5">{copyText('estateOverview.estateType')}</th>
                <th className="px-4 py-3.5">{copyText('estateOverview.rentCharge')}</th>
                <th className="px-4 py-3.5">{copyText('common.status')}</th>
                <th className="px-4 py-3.5 text-right">{copyText('common.actions')}</th>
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
                            {canViewTenants ? u.currentTenant?.fullName ?? copyText('estateOverview.noResidentLinked') : canViewOccupancy && u.occupancy === 'OCCUPIED' ? copyText('estateOverview.residentDetailsRestricted') : copyText('estateOverview.unitRecord')}
                          </p>
                          <p className="truncate text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                            {canViewOccupancy ? titleize(u.occupancy) : copyText('estateOverview.residentStatusRestricted')}
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* Estate & typology */}
                    <td data-label="Estate & type" className="px-4 py-4">
                      <p className="text-sm" style={{ color: 'var(--text)' }}>
                        {u.listing?.title ?? u.buildingName ?? copyText('estateOverview.unassignedEstate')}
                      </p>
                      <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                        {u.bedrooms}{copyText('estateOverview.bed')} {TYPE_LABELS[u.type] ?? titleize(u.type)} {copyText('estateOverview.unit')} {u.unitNumber}
                      </p>
                    </td>

                    {/* Service charge */}
                    <td data-label="Rent / charge" className="px-4 py-4">
                      {canViewFinance ? <>
                        <p className="text-sm font-semibold font-mono" style={{ color: 'var(--text)' }}>{copyText('navigation.rent')} {u.rent === null ? '—' : ngn(u.rent, locale)}</p>
                        <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>{copyText('common.serviceCharge')} {u.serviceCharge === null ? '—' : ngn(u.serviceCharge, locale)}</p>
                      </> : <span className="text-xs" style={{ color: 'var(--muted-foreground)' }}>{copyText('common.restricted')}</span>}
                    </td>

                    {/* Status */}
                    <td data-label="Status" className="px-4 py-4">
                      <div className="flex flex-col gap-1">
                        {canViewMaintenance && isMaintenance ? (
                          <Pill label={copyText('navigation.maintenance')} tone="warn" />
                        ) : canViewOccupancy && u.occupancy === 'VACANT' ? (
                          <Pill label={copyText('common.vacant')} tone="muted" />
                        ) : canViewOccupancy && u.occupancy === 'NOTICE_GIVEN' ? (
                          <Pill label={copyText('estateOverview.noticeGiven')} tone="warn" />
                        ) : canViewOccupancy && u.occupancy === 'OCCUPIED' ? (
                          <Pill label={copyText('common.occupied')} tone="success" />
                        ) : <Pill label={copyText('common.restricted')} tone="muted" />}
                        {canViewFinance && isOverdue && <Pill label={copyText('estateOverview.serviceChargeOverdue')} tone="danger" />}
                        {canViewMaintenance && u.nextMaintenanceDate && (
                          <span className="text-[10px]" style={{ color: 'var(--muted-foreground)' }}>
                            {copyText('estateOverview.nextSvc')} {formatDate(u.nextMaintenanceDate, locale)}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-4">
                      <div className="flex items-center justify-end gap-1">
                        <Button asChild size="sm" variant="ghost" className="h-8 w-8 p-0" title={copyText('operations.viewUnit')}>
                          <Link href={`/dashboard/estate-manager/units/${u.id}`}>
                            <Building2 className="h-3.5 w-3.5" />
                          </Link>
                        </Button>
                        {canViewMaintenance && canViewMaintenanceDetails && (isMaintenance || isOverdue) ? (
                          <Button asChild size="sm" variant="ghost" className="h-8 w-8 p-0" title={copyText('operations.openMaintenance')}>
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
            ? copyText('estateOverview.noUnitsToDisplay')
            : copyText('estateOverview.showingStartEndOfTotalUnits', { start: (safePage - 1) * PAGE_SIZE + 1, end: Math.min(safePage * PAGE_SIZE, filtered.length), total: filtered.length })}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage(safePage - 1)}
            className="inline-flex items-center gap-1 rounded-lg bg-surface-container px-3 py-1.5 text-xs font-medium transition-colors hover:bg-surface-highlight disabled:opacity-40"
            style={{ color: 'var(--muted-foreground)' }}
          >
            <ChevronLeft className="h-3.5 w-3.5" /> {copyText('common.previous')}
          </button>
          <span
            className="rounded-lg bg-primary-container px-3 py-1.5 text-xs font-semibold text-white"
          >
            {safePage}
          </span>
          <span className="text-xs" style={{ color: 'var(--muted-foreground)' }}>{copyText('common.ofTotal', { total: totalPages })}</span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage(safePage + 1)}
            className="inline-flex items-center gap-1 rounded-lg bg-surface-container px-3 py-1.5 text-xs font-medium transition-colors hover:bg-surface-highlight disabled:opacity-40"
            style={{ color: 'var(--muted-foreground)' }}
          >
            {copyText('common.next')} <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Maintenance dispatch panel ──────────────────────────────────────────────
function MaintenancePanel({ data }: { data: EstateCommandData }) {
  const copyText = useTranslations();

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
            <h3 className="text-base font-bold" style={{ color: 'var(--text)' }}>{copyText('estateOverview.maintenanceDispatch')}</h3>
          </div>
          <Pill label={canViewMaintenance ? copyText('estateOverview.valueOpen', { value: workOrders.open }) : copyText('common.restricted')} tone={canViewMaintenance && workOrders.open > 0 ? 'primary' : 'muted'} />
        </div>

        {!canViewMaintenance ? (
          <p className="rounded-md bg-surface-container-low p-4 text-sm" style={{ color: 'var(--muted-foreground)' }}>{copyText('estateOverview.maintenanceRecordsAreRestrictedForThisWorkspaceRole')}</p>
        ) : !canViewDetails ? (
          <div className="rounded-md bg-surface-container-low p-4">
            <p className="text-sm font-medium" style={{ color: 'var(--text)' }}>{workOrders.open} {copyText('estateOverview.openWorkOrders')}</p>
            <p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>{copyText('estateOverview.thisRoleCanViewMaintenanceSummariesWorkOrderDetails')}</p>
          </div>
        ) : recentTickets.length === 0 ? (
          <EmptyPanel
            icon={Wrench}
            title={copyText('estateOverview.noWorkOrdersOpen')}
            description={copyText('estateOverview.tenantAndFacilityTicketsWillAppearHereForDispatch')}
            action={{ label: copyText('estateOverview.openMaintenanceDesk'), href: '/dashboard/estate-manager/maintenance' }}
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
                      {t.raisedBy ? ' ' + copyText('estateOverview.raisedByValue', { value: t.raisedBy }) : ''}
                    </p>
                  </div>
                  <Pill label={titleize(t.status)} tone={TICKET_STATUS_TONE[t.status] ?? 'muted'} />
                </div>
                <div className="mt-2 flex items-center justify-between pt-1">
                  <span className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                    {titleize(t.priority)} priority
                    {t.assignedTo ? ` • ${t.assignedTo}` : copyText('estateOverview.unassigned')}
                  </span>
                  <Link
                    href={`/dashboard/estate-manager/maintenance/${t.id}`}
                    className="text-[11px] font-medium hover:underline"
                    style={{ color: ACCENT }}
                  >
                    {copyText('estateOverview.dispatch')}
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
            {copyText('common.viewAll')} {workOrders.total} {copyText('estateOverview.workOrders')} <ArrowRight className="h-3.5 w-3.5" />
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
  const copyText = useTranslations();
  const locale = useLocale() + '-NG';

  const max = Math.max(0, ...months.map((month) => Math.max(month.billed, month.collected)));
  if (max === 0) {
    return (
      <EmptyPanel
        icon={TrendingUp}
        title={copyText('estateOverview.noFinancialActivityInThisPeriod')}
        description={copyText('estateOverview.billedIncomeAndCollectionsWillAppearHereAfterA')}
        action={{ label: copyText('estateOverview.openFinancialReports'), href: '/dashboard/estate-manager/financials' }}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4 text-xs" style={{ color: 'var(--muted-foreground)' }}>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-primary/35" /> {copyText('workspace.billed')}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-primary" /> {copyText('common.collected')}</span>
      </div>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
        {months.map((month) => {
          const billedHeight = Math.max(2, (month.billed / max) * 100);
          const collectedHeight = Math.max(2, (month.collected / max) * 100);
          return (
            <div key={month.month} className="min-w-0 text-center">
              <div className="flex h-28 items-end justify-center gap-1 rounded-md bg-surface-container-low/70 px-2 pt-2" aria-label={copyText('estateOverview.monthSummary', { month: month.month, billed: ngn(month.billed, locale), collected: ngn(month.collected, locale) })}>
                <div className="w-3 rounded-t bg-primary/35" style={{ height: `${billedHeight}%` }} title={copyText('estateOverview.billedValue', { value: ngn(month.billed, locale) })} />
                <div className="w-3 rounded-t bg-primary" style={{ height: `${collectedHeight}%` }} title={copyText('estateOverview.collectedValue', { value: ngn(month.collected, locale) })} />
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
  const copyText = useTranslations();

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
      toast({ title: copyText('estateOverview.chooseABuilding'), description: copyText('estateOverview.selectTheLocationForThisWorkOrder'), variant: 'destructive' });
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
      toast({ title: copyText('estateOverview.workOrderCreated'), description: copyText('estateOverview.theMaintenanceTeamCanNowReviewAndAssignIt') });
      onCreated();
    } catch (error) {
      toast({
        title: copyText('estateOverview.workOrderCouldNotBeCreated'),
        description: error instanceof Error ? error.message : copyText('workflow.retry'),
        variant: 'destructive',
      });
    }
  };

  const fieldClass = 'mt-1 h-10 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary';

  return (
    <form onSubmit={submit} className="glass-card space-y-4 p-5" aria-label={copyText('workflow.order')}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold" style={{ color: 'var(--text)' }}>{priority === 'urgent' ? copyText('estateOverview.reportAnUrgentIssue') : copyText('estateOverview.createAWorkOrder')}</h2>
          <p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>{copyText('estateOverview.thisCreatesAMaintenanceTicketInTheExistingOperations')}</p>
        </div>
        <button type="button" onClick={onCancel} className="rounded-md p-1.5 text-muted-foreground hover:bg-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label={copyText('estateOverview.closeWorkOrderForm')}>
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-medium" style={{ color: 'var(--text)' }}>
          {copyText('workspace.building')} <span className="text-destructive" aria-hidden="true">*</span>
          <select className={fieldClass} required value={buildingId} onChange={(event) => { setBuildingId(event.target.value); setUnitId(''); }}>
            <option value="">{copyText('estateOverview.selectBuilding')}</option>
            {buildings.map((building) => <option key={building.id} value={building.id}>{building.name}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium" style={{ color: 'var(--text)' }}>
          {copyText('common.unit')} <span className="font-normal text-muted-foreground">{copyText('workspace.optional')}</span>
          <select className={fieldClass} value={unitId} onChange={(event) => setUnitId(event.target.value)} disabled={unitsInBuilding.length === 0}>
            <option value="">{copyText('estateOverview.buildingLevel')}</option>
            {unitsInBuilding.map((unit) => <option key={unit.id} value={unit.id}>{unit.unitNumber}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium" style={{ color: 'var(--text)' }}>
          {copyText('workspace.issueTitle')}
          <Input className="mt-1" required minLength={5} maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} placeholder={copyText('estateOverview.eGWaterLeakInGroundFloorLobby')} />
        </label>
        <label className="text-xs font-medium" style={{ color: 'var(--text)' }}>
          {copyText('common.category')}
          <select className={fieldClass} value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="other">{copyText('common.other')}</option>
            <option value="plumbing">{copyText('workflow.plumbing')}</option>
            <option value="electrical">{copyText('workflow.electrical')}</option>
            <option value="structural">{copyText('operations.structural')}</option>
            <option value="security">{copyText('common.security')}</option>
            <option value="cleaning">{copyText('operations.cleaning')}</option>
          </select>
        </label>
        <label className="text-xs font-medium" style={{ color: 'var(--text)' }}>
          {copyText('common.priority')}
          <select className={fieldClass} value={priority} onChange={(event) => setPriority(event.target.value as 'low' | 'medium' | 'high' | 'urgent')}>
            <option value="low">{copyText('events.low')}</option>
            <option value="medium">{copyText('events.medium')}</option>
            <option value="high">{copyText('events.high')}</option>
            <option value="urgent">{copyText('events.urgent')}</option>
          </select>
        </label>
        <label className="text-xs font-medium sm:col-span-2" style={{ color: 'var(--text)' }}>
          {copyText('common.description')} <span className="font-normal text-muted-foreground">{copyText('workspace.optional')}</span>
          <textarea className={`${fieldClass} h-auto min-h-20 py-2`} maxLength={2000} value={description} onChange={(event) => setDescription(event.target.value)} placeholder={copyText('estateOverview.addDetailsThatWillHelpTheTeamAssessThe')} />
        </label>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>{copyText('common.cancel')}</Button>
        <Button type="submit" disabled={createTicket.isPending || !buildingId}>
          {createTicket.isPending ? copyText('common.creating') : copyText('workflow.order')}
        </Button>
      </div>
    </form>
  );
}

function BusinessVerificationBanner({ orgId, isVerified }: { orgId: string; isVerified: boolean }) {
  const copyText = useTranslations();

  const [dismissed, setDismissed] = useState(false);
  const verificationQuery = useQuery({
    queryKey: ['estate-business-verification', orgId],
    queryFn: async () => {
      const response = await fetch(`/api/dashboard/estate-manager/verifications?orgId=${encodeURIComponent(orgId)}`, { cache: 'no-store' });
      if (!response.ok) throw new Error(copyText('estateOverview.couldNotLoadVerificationStatus'));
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
          <p className="text-sm font-semibold" style={{ color: 'var(--text)' }}>{rejected ? copyText('estateOverview.verificationNeedsACorrection') : inReview ? copyText('estateOverview.businessVerificationInReview') : copyText('estateOverview.businessVerificationIncomplete')}</p>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--muted-foreground)' }}>{message}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2 pl-7 sm:pl-0">
        <Button asChild size="sm" variant={rejected ? 'destructive' : 'default'}>
          <Link href="/dashboard/estate-manager/verification">{inReview ? copyText('estateOverview.viewStatus') : copyText('estateOverview.continueVerification')}</Link>
        </Button>
        <button type="button" onClick={() => setDismissed(true)} className="rounded-md p-2 text-muted-foreground hover:bg-background/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label={copyText('estateOverview.dismissVerificationNoticeTemporarily')} title={copyText('estateOverview.dismissTemporarily')}>
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

// ─── Main dashboard ──────────────────────────────────────────────────────────
export default function EstateCommandClient({ userName }: { userName: string }) {
  const copyText = useTranslations();
  const locale = useLocale() + '-NG';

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
  const period = useMemo(() => periodForPreset(rangePreset, customFrom, customTo, copyText), [rangePreset, customFrom, customTo, copyText]);
  const rangeIsValid = period.from <= period.to;
  const { data, isLoading, error, refetch, isFetching, dataUpdatedAt } = useEstateCommand(orgId, propertyId || null);
  const financialQuery = useQuery({
    queryKey: ['estate-manager-financials', orgId ?? 'none', propertyId || 'all', period.from, period.to],
    queryFn: async () => {
      const params = new URLSearchParams({ orgId: orgId!, from: period.from, to: period.to });
      if (propertyId) params.set('propertyId', propertyId);
      const response = await fetch(`/api/dashboard/estate-manager/financials?${params.toString()}`, { cache: 'no-store' });
      const json = await response.json();
      if (!response.ok) throw new Error(json?.error || copyText('estateOverview.financialReportFailedValue', { value: response.status }));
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
          title={copyText('estateOverview.noOrganizationYet')}
          description={copyText('estateOverview.createOrLinkAnOrganizationToStartManagingAn')}
          actionLabel={copyText('workspace.createOrganization')}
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
      id: 'urgent-work-orders', label: copyText('estateOverview.urgentMaintenanceWorkOrders'), count: data.workOrders.urgent, amount: null, urgency: 'high' as const, href: data.permissions.canViewMaintenanceDetails ? '/dashboard/estate-manager/maintenance' : undefined,
    }] : []),
    ...(data?.permissions.canViewMaintenance && data.workOrders.overdue > 0 ? [{
      id: 'overdue-work-orders', label: copyText('estateOverview.overdueWorkOrders'), count: data.workOrders.overdue, amount: null, urgency: 'high' as const, href: data.permissions.canViewMaintenanceDetails ? '/dashboard/estate-manager/maintenance' : undefined,
    }] : []),
    ...(data?.permissions.canViewIncidents && data.incidents.open > 0 ? [{
      id: 'open-incidents', label: copyText('estateOverview.unresolvedSafetyIncidents'), count: data.incidents.open, amount: null, urgency: 'high' as const, href: '/dashboard/estate-manager/portfolio',
    }] : []),
    ...(data?.permissions.canViewInspections && data.inspections.overdue > 0 ? [{
      id: 'overdue-inspections', label: copyText('estateOverview.overdueInspections'), count: data.inspections.overdue, amount: null, urgency: 'medium' as const, href: '/dashboard/estate-manager/portfolio?tab=buildings',
    }] : []),
    ...(expiringLeases.length > 0 ? [{
      id: 'ending-leases', label: copyText('estateOverview.leasesEndingInTheNext60Days'), count: expiringLeases.length, amount: null, urgency: 'medium' as const, href: '/dashboard/estate-manager/agreements',
    }] : []),
  ].sort((a, b) => (a.urgency === 'high' ? 0 : a.urgency === 'medium' ? 1 : 2) - (b.urgency === 'high' ? 0 : b.urgency === 'medium' ? 1 : 2));

  const upcomingItems = [
    ...(data?.permissions.canViewInspections ? data.inspections.recent : []).flatMap((inspection) => inspection.scheduledFor && new Date(inspection.scheduledFor) >= now && !['completed', 'cancelled'].includes(inspection.status.toLowerCase())
      ? [{ id: `inspection-${inspection.id}`, title: inspection.title, date: inspection.scheduledFor, location: inspection.unit ? `${inspection.building.name} · ${inspection.unit.unitNumber}` : inspection.building.name, href: `/dashboard/estate-manager/portfolio/buildings/${inspection.building.id}` }]
      : []),
    ...(data?.units ?? []).flatMap((unit) => {
      const items: Array<{ id: string; title: string; date: string; location: string; href: string }> = [];
      if (data?.permissions.canViewMaintenance && unit.nextMaintenanceDate && new Date(unit.nextMaintenanceDate) >= now) {
        items.push({ id: `maintenance-${unit.id}`, title: copyText('estateOverview.scheduledMaintenance'), date: unit.nextMaintenanceDate, location: `${unit.buildingName ?? unit.listing?.title ?? 'Property'} · ${unit.unitNumber}`, href: `/dashboard/estate-manager/units/${unit.id}` });
      }
      if (data?.permissions.canViewLeases && unit.leaseEndDate && new Date(unit.leaseEndDate) >= now && ['OCCUPIED', 'NOTICE_GIVEN'].includes(unit.occupancy)) {
        items.push({ id: `lease-${unit.id}`, title: unit.occupancy === 'NOTICE_GIVEN' ? copyText('estateOverview.moveOutLeaseEnd') : copyText('estateOverview.leaseEnd'), date: unit.leaseEndDate, location: `${unit.buildingName ?? unit.listing?.title ?? 'Property'} · ${unit.unitNumber}`, href: `/dashboard/estate-manager/units/${unit.id}` });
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
        <AnimatedContent className="em-hero" distance={24} duration={0.65} blur={6}>
          <span className="em-kicker"><Building2 size={15} />{organization.name}</span>
          <h1><BlurText text={copyText('estateOverview.estateOverview')} as="span" delay={60} duration={0.45} direction="top" blur={7} distance={14} /></h1>
          <div className="em-actions">
            {data?.permissions.canCreateWorkOrders && <Button onClick={() => { setWorkOrderPriority('medium'); setShowWorkOrderForm(open => !open); }}>
              <Plus size={16} /> {copyText('workflow.order')}
            </Button>}
            {data?.permissions.canManagePortfolio && <Button variant={data.permissions.canCreateWorkOrders ? 'outline' : 'default'} asChild>
              <Link href="/dashboard/estate-manager/portfolio/buildings/new"><Building2 size={16} /> {copyText('operations.addBuilding')}</Link>
            </Button>}
            {(data?.permissions.canManagePortfolio || data?.permissions.canViewCommunications || data?.permissions.canCreateWorkOrders) &&
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button variant="outline">{copyText('discovery.moreActions')} <ChevronDown size={14} /></Button></DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  {data.permissions.canManagePortfolio && <DropdownMenuItem asChild><Link href="/dashboard/estate-manager/units/new"><Plus size={16} /> {copyText('common.addUnit')}</Link></DropdownMenuItem>}
                  {data.permissions.canViewCommunications && <DropdownMenuItem asChild><Link href="/dashboard/estate-manager/messages"><Megaphone size={16} /> {copyText('estateOverview.residentMessages')}</Link></DropdownMenuItem>}
                  {data.permissions.canCreateWorkOrders && <DropdownMenuItem onSelect={() => { setWorkOrderPriority('urgent'); setShowWorkOrderForm(true); }}><AlertTriangle size={16} /> {copyText('estateOverview.logUrgentIssue')}</DropdownMenuItem>}
                </DropdownMenuContent>
              </DropdownMenu>}
          </div>
        </AnimatedContent>

        <section className="em-report" aria-label={copyText('estateOverview.dashboardFilters')}>
          <button type="button" className="em-filter-toggle" aria-expanded={reportOpen} aria-controls="report-fields" onClick={() => setReportOpen(!reportOpen)}>
            <CalendarDays size={16} />
            <span>{data?.buildings.find(building => building.id === propertyId)?.name || copyText('navigation.allProperties')}{data?.permissions.canViewFinance && ` · ${period.label}`}</span>
            <ChevronDown size={16} />
          </button>
          <div id="report-fields" className="em-report-fields" data-open={reportOpen}>
            <label className="text-xs font-medium" style={{ color: 'var(--muted-foreground)' }}>
              {copyText('navigation.workspace')}
              <select className="mt-1 h-10 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary" value={orgId} onChange={(event) => handleOrganizationChange(event.target.value)} disabled={organizations.length < 2}>
                {organizations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            {canSelectProperty && <label className="text-xs font-medium" style={{ color: 'var(--muted-foreground)' }}>
                {copyText('estateOverview.propertyBuilding')}
                <select className="mt-1 h-10 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary" value={propertyId} onChange={(event) => setPropertyId(event.target.value)}>
                  <option value="">{copyText('navigation.allProperties')}</option>
                  {(data?.buildings ?? []).map((building) => <option key={building.id} value={building.id}>{building.name}</option>)}
                </select>
              </label>}
            {data?.permissions.canViewFinance && <label className="text-xs font-medium" style={{ color: 'var(--muted-foreground)' }}>
              {copyText('workflow.period')}
              <select className="mt-1 h-10 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary" value={rangePreset} onChange={(event) => setRangePreset(event.target.value as RangePreset)}>
                <option value="today">{copyText('common.today')}</option>
                <option value="week">{copyText('events.thisWeek')}</option>
                <option value="month">{copyText('workspace.thisMonth')}</option>
                <option value="quarter">{copyText('estateOverview.thisQuarter')}</option>
                <option value="year">{copyText('estateOverview.thisYear')}</option>
                <option value="custom">{copyText('estateOverview.customRange')}</option>
              </select>
            </label>}
            {data?.permissions.canViewFinance && rangePreset === 'custom' ? (
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs font-medium" style={{ color: 'var(--muted-foreground)' }}>
                  {copyText('common.from')}
                  <input type="date" className="mt-1 h-10 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary" value={customFrom} onChange={(event) => setCustomFrom(event.target.value)} aria-label={copyText('estateOverview.customDateRangeStart')} />
                </label>
                <label className="text-xs font-medium" style={{ color: 'var(--muted-foreground)' }}>
                  {copyText('common.to')}
                  <input type="date" className="mt-1 h-10 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary" value={customTo} onChange={(event) => setCustomTo(event.target.value)} aria-label={copyText('estateOverview.customDateRangeEnd')} />
                </label>
              </div>
            ) : (
              <div className="flex items-end justify-between gap-3 pb-1 text-xs">
                <span style={{ color: 'var(--muted-foreground)' }}>{copyText('common.updated')} {formatRelativeAge(syncStamp)}</span>
                <Button type="button" variant="outline" size="sm" onClick={handleRefresh} disabled={!rangeIsValid || isFetching || financialQuery.isFetching} className="gap-1.5">
                  <RefreshCw className={`h-3.5 w-3.5 ${isFetching || financialQuery.isFetching ? 'animate-spin' : ''}`} /> {copyText('common.refresh')}
                </Button>
              </div>
            )}
          </div>
          {data?.permissions.canViewFinance && rangePreset === 'custom' && (
            <div className="flex items-center justify-between gap-3 text-xs xl:min-w-52">
              <span style={{ color: 'var(--muted-foreground)' }}>{copyText('common.updated')} {formatRelativeAge(syncStamp)}</span>
              <Button type="button" variant="outline" size="sm" onClick={handleRefresh} disabled={!rangeIsValid || isFetching || financialQuery.isFetching} className="gap-1.5">
                <RefreshCw className={`h-3.5 w-3.5 ${isFetching || financialQuery.isFetching ? 'animate-spin' : ''}`} /> {copyText('common.refresh')}
              </Button>
            </div>
          )}
          {!rangeIsValid && <p className="text-xs text-destructive" role="alert">{copyText('estateOverview.chooseAStartDateOnOrBeforeTheEnd')}</p>}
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
          <ErrorState message={(error as Error).message ?? copyText('estateOverview.unknownError')} onRetry={() => refetch()} />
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

            <section className="em-kpis" aria-label={copyText('estateOverview.portfolioSummary')}>
              <KpiCard
                icon={Building2}
                badge={!data.permissions.canViewPortfolio ? copyText('common.restricted') : (data.fleet.totalUnits ?? 0) > 0 ? copyText('estateOverview.portfolioActive') : copyText('estateOverview.setup')}
                badgeTone={!data.permissions.canViewPortfolio ? 'muted' : (data.fleet.totalUnits ?? 0) > 0 ? 'success' : 'muted'}
                label={copyText('navigation.portfolio')}
                value={!data.permissions.canViewPortfolio ? copyText('common.restricted') : String(data.fleet.totalUnits ?? 0)}
                valueSuffix={!data.permissions.canViewPortfolio ? copyText('estateOverview.askOwner') : copyText('estateOverview.managed')}
                footerLeft={copyText('estateOverview.estatesBuildings')}
                footerRight={data.permissions.canViewPortfolio ? `${data.fleet.estateCount ?? 0} / ${data.fleet.buildingCount ?? 0}` : copyText('common.restricted')}
                href={data.permissions.canViewPortfolio ? '/dashboard/estate-manager/portfolio' : undefined}
                detailRows={data.permissions.canViewPortfolio ? [
                  { label: copyText('estateOverview.residentialUnits'), value: String(data.fleet.residentialUnits ?? 0) },
                  { label: copyText('estateOverview.commercialUnits'), value: String(data.fleet.commercialUnits ?? 0) },
                ] : []}
              />
              <KpiCard
                icon={ChartPie}
                badge={!data.permissions.canViewOccupancy ? copyText('common.restricted') : occupancyRate === null ? copyText('estateOverview.registered') : copyText('estateOverview.current')}
                badgeTone={!data.permissions.canViewOccupancy || occupancyRate === null ? 'muted' : occupancyRate >= 80 ? 'success' : 'warn'}
                label={copyText('common.occupancy')}
                value={!data.permissions.canViewOccupancy ? copyText('common.restricted') : occupancyRate === null ? copyText('estateOverview.notAvailable') : `${occupancyRate}%`}
                valueSuffix={!data.permissions.canViewOccupancy ? copyText('estateOverview.askOwner') : occupancyRate === null ? copyText('estateOverview.addUnits') : copyText('estateOverview.occupiedUnits', { count: data.fleet.occupiedUnits ?? 0 })}
                footerLeft={copyText('estateOverview.vacantUnavailable')}
                footerRight={data.permissions.canViewOccupancy ? `${data.fleet.vacantUnits ?? 0} / ${data.fleet.unavailableUnits ?? 0}` : copyText('common.restricted')}
                footerRightTone={data.permissions.canViewOccupancy && (data.fleet.vacantUnits ?? 0) > 0 ? 'warn' : 'success'}
                href={data.permissions.canViewOccupancy ? '/dashboard/estate-manager/portfolio/analytics' : undefined}
                progress={data.permissions.canViewOccupancy ? occupancyRate : null}
                detailRows={data.permissions.canViewOccupancy ? [
                  { label: copyText('workflow.ongoing'), value: data.permissions.canViewMaintenance ? String(data.fleet.maintenanceUnits ?? 0) : 'Restricted' },
                  { label: copyText('estateOverview.noticeGiven'), value: String(data.fleet.noticeUnits ?? 0) },
                ] : []}
              />
              <KpiCard
                icon={Receipt}
                badge={!data.permissions.canViewFinance ? copyText('common.restricted') : financialQuery.isLoading ? copyText('estateOverview.loading') : financial?.hasActivity ? formatPercentChange(financial.kpis.change?.collected, copyText) ?? period.label : copyText('estateOverview.noRecords')}
                badgeTone={!data.permissions.canViewFinance || !financial?.hasActivity ? 'muted' : (financial.kpis.change?.collected ?? 0) < 0 ? 'warn' : 'primary'}
                label={copyText('navigation.collections')}
                value={!data.permissions.canViewFinance ? copyText('common.restricted') : financial?.hasActivity ? compactNgn(financial.kpis.collected) : copyText('estateOverview.notAvailable')}
                valueSuffix={!data.permissions.canViewFinance ? copyText('estateOverview.askOwner') : financial?.hasActivity ? copyText('common.collected') : copyText('estateOverview.noFinances')}
                footerLeft={data.permissions.canViewFinance ? copyText('estateOverview.collectionRate') : copyText('estateOverview.financeAccess')}
                footerRight={!data.permissions.canViewFinance ? copyText('common.restricted') : financial?.kpis.collectionRate === null || financial?.kpis.collectionRate === undefined ? copyText('estateOverview.notAvailable') : `${financial.kpis.collectionRate}%`}
                footerRightTone={data.permissions.canViewFinance && financial?.kpis.collectionRate !== null && financial?.kpis.collectionRate !== undefined && financial.kpis.collectionRate >= 90 ? 'success' : 'warn'}
                href={data.permissions.canViewFinance ? '/dashboard/estate-manager/financials' : undefined}
                detailRows={data.permissions.canViewFinance ? [
                  { label: copyText('estateOverview.rentCollected'), value: rentRow ? compactNgn(rentRow.collected) : financial?.hasActivity ? '₦0' : copyText('estateOverview.notAvailable') },
                  { label: copyText('estateOverview.outstandingRent'), value: rentRow ? compactNgn(rentRow.outstanding) : financial?.hasActivity ? '₦0' : copyText('estateOverview.notAvailable') },
                  { label: copyText('estateOverview.serviceChargesCollected'), value: serviceChargeRow ? compactNgn(serviceChargeRow.collected) : financial?.hasActivity ? '₦0' : copyText('estateOverview.notAvailable') },
                  { label: copyText('estateOverview.outstandingServiceCharges'), value: serviceChargeRow ? compactNgn(serviceChargeRow.outstanding) : financial?.hasActivity ? '₦0' : copyText('estateOverview.notAvailable') },
                ] : []}
              />
              <KpiCard
                icon={Wrench}
                badge={!data.permissions.canViewMaintenance ? copyText('common.restricted') : data.workOrders.urgent > 0 ? copyText('estateOverview.urgent', { count: data.workOrders.urgent }) : data.workOrders.open > 0 ? copyText('estateOverview.requests') : copyText('estateOverview.noWorkOrdersOpen')}
                badgeTone={!data.permissions.canViewMaintenance ? 'muted' : data.workOrders.urgent > 0 ? 'danger' : data.workOrders.open > 0 ? 'warn' : 'muted'}
                label={copyText('navigation.maintenance')}
                value={data.permissions.canViewMaintenance ? String(data.workOrders.open) : copyText('common.restricted')}
                valueSuffix={data.permissions.canViewMaintenance ? copyText('estateOverview.openWorkOrders') : copyText('estateOverview.askOwner')}
                footerLeft={copyText('estateOverview.overdueCritical')}
                footerRight={data.permissions.canViewMaintenance ? `${data.workOrders.overdue} / ${data.workOrders.urgent}` : copyText('common.restricted')}
                footerRightTone={data.permissions.canViewMaintenance && data.workOrders.overdue + data.workOrders.urgent > 0 ? 'danger' : 'success'}
                href={data.permissions.canViewMaintenance ? '/dashboard/estate-manager/maintenance' : undefined}
                detailRows={data.permissions.canViewMaintenance ? [
                  { label: copyText('estateOverview.newRequests'), value: String(data.workOrders.new) },
                  { label: copyText('support.inProgress'), value: String(data.workOrders.inProgress) },
                ] : []}
              />
            </section>

            <section className={`${PANEL} p-5`} data-clear={!alerts.length && !financialQuery.isError} aria-labelledby="attention-title">
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <h2 id="attention-title" className="text-lg font-semibold" style={{ color: 'var(--text)' }}>{copyText('estateOverview.attentionRequired')}</h2>
                  <p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>{copyText('estateOverview.operationalAndFinancialExceptionsFromTheSelectedWorkspaceAnd')}</p>
                </div>
                {alerts.length > 0 && <Pill label={copyText('estateOverview.valueItems', { value: alerts.length })} tone="warn" />}
              </div>
              {financialQuery.isError && <p className="mb-3 rounded-md bg-destructive/5 px-3 py-2 text-xs text-destructive" role="alert">{copyText('estateOverview.financialAlertsCouldNotBeLoadedRetryTheFinancial')}</p>}
              {alerts.length === 0 ? (
                <div className="flex items-center gap-2 rounded-md bg-emerald-50/70 px-3 py-3 text-sm text-emerald-900 dark:bg-emerald-500/5 dark:text-emerald-200">
                  <CircleCheck className="h-4 w-4 shrink-0" />
                  {data.permissions.canViewFinance || data.permissions.canViewMaintenance || data.permissions.canViewInspections || data.permissions.canViewIncidents || data.permissions.canViewLeases
                    ? copyText('estateOverview.noIssuesNeedYourAttention')
                    : copyText('estateOverview.exceptionDetailsAreRestrictedForThisWorkspaceRole')}
                </div>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {alerts.slice(0, 9).map((alert) => {
                    const content = <>
                      <span className="flex min-w-0 items-start gap-2.5">
                        <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${alert.urgency === 'high' ? 'text-destructive' : 'text-amber-700 dark:text-amber-300'}`} />
                        <span className="min-w-0">
                          <span className="block text-sm font-medium" style={{ color: 'var(--text)' }}>{alert.label}</span>
                          <span className="mt-1 block text-xs" style={{ color: 'var(--muted-foreground)' }}>{copyText('estateOverview.recordCount', { count: alert.count })}{alert.amount !== null ? ` · ${ngn(alert.amount, locale)}` : ''}</span>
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

            <section className="grid gap-4 xl:grid-cols-12" aria-label={copyText('estateOverview.portfolioAndFinancialPerformance')}>
              <div className={`${PANEL} p-5 xl:col-span-5`}>
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold" style={{ color: 'var(--text)' }}>{data.estates.length ? copyText('estateOverview.occupancyByEstate') : copyText('overview.unitOccupancy')}</h2>
                    <p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>{copyText('estateOverview.currentUnitStatusAcrossTheSelectedPropertyScope')}</p>
                  </div>
                  {data.permissions.canViewPortfolio && <Button asChild variant="ghost" size="sm" className="gap-1">
                    <Link href="/dashboard/estate-manager/portfolio">{copyText('navigation.portfolio')} <ArrowRight className="h-3.5 w-3.5" /></Link>
                  </Button>}
                </div>
                {!data.permissions.canViewOccupancy ? (
                  <p className="rounded-md bg-surface-container-low p-3 text-sm" style={{ color: 'var(--muted-foreground)' }}>{copyText('estateOverview.occupancyDetailsAreRestrictedForThisWorkspaceRole')}</p>
                ) : data.estates.length === 0 && (data.fleet.totalUnits ?? 0) > 0 ? (
                  <div className="em-occupancy">
                    <div>
                      <svg className="em-ring" viewBox="0 0 40 40" aria-hidden>
                        <circle cx="20" cy="20" r="16" pathLength="100" />
                        <circle cx="20" cy="20" r="16" pathLength="100" strokeDasharray={`${occupancyRate ?? 0} 100`} />
                      </svg>
                      <strong>{occupancyRate === null ? '—' : `${occupancyRate}%`}</strong>
                    </div>
                    <dl>{[[copyText('common.occupied'),data.fleet.occupiedUnits], [copyText('common.vacant'),data.fleet.vacantUnits], [copyText('common.unavailable'),data.fleet.unavailableUnits]].map(([label, count]) =>
                      <div key={label}><dt>{label}</dt><dd>{count ?? '—'}</dd></div>
                    )}</dl>
                  </div>
                ) : data.estates.length === 0 ? (
                  <EmptyPanel icon={Building2} title={copyText('estateOverview.yourPortfolioIsNotConfiguredYet')} description={copyText('estateOverview.addPropertiesAndUnitsToStartTrackingOccupancyAnd')} action={{ label: copyText('estateOverview.addAProperty'), href: '/dashboard/estate-manager/portfolio/buildings/new' }} />
                ) : (
                  <div className="divide-y divide-border/70">
                    {data.estates.map((estate) => {
                      const rate = estate.unitCount > 0 ? Math.round((estate.occupiedCount / estate.unitCount) * 100) : null;
                      return (
                        <div key={estate.id} className="py-3 first:pt-0 last:pb-0">
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold" style={{ color: 'var(--text)' }}>{estate.name}</p>
                              <p className="mt-0.5 truncate text-xs" style={{ color: 'var(--muted-foreground)' }}>{estate.address ?? copyText('estateOverview.addressNotRecorded')}</p>
                            </div>
                            <span className="shrink-0 text-sm font-semibold tabular-nums" style={{ color: 'var(--text)' }}>{rate === null ? copyText('estateOverview.notAvailable') : `${rate}%`}</span>
                          </div>
                          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-container-high" role="meter" aria-label={copyText('estateOverview.valueOccupancy', { value: estate.name })} aria-valuemin={0} aria-valuemax={100} aria-valuenow={rate ?? 0}>
                            {rate !== null && <div className="h-full rounded-full bg-primary" style={{ width: `${rate}%` }} />}
                          </div>
                          <p className="mt-1.5 text-[11px]" style={{ color: 'var(--muted-foreground)' }}>{copyText('estateOverview.occupancy', { occupied: estate.occupiedCount, total: estate.unitCount })} · {data.permissions.canViewMaintenance ? copyText('estateOverview.valueOpenWorkOrders', { value: estate.openTickets ?? 0 }) : copyText('estateOverview.maintenanceDetailsRestricted')}</p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className={`${PANEL} p-5 xl:col-span-7`}>
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold" style={{ color: 'var(--text)' }}>{copyText('estateOverview.financialPerformance')}</h2>
                    <p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>{period.label} {copyText('estateOverview.billedIncomeAndCollectedPaymentsFromRecordedInvoicesAnd')}</p>
                  </div>
                  <Button asChild variant="ghost" size="sm" className="gap-1">
                    <Link href="/dashboard/estate-manager/financials">{copyText('estateOverview.openFinancialReports')} <ArrowRight className="h-3.5 w-3.5" /></Link>
                  </Button>
                </div>
                {!data.permissions.canViewFinance ? (
                  <p className="rounded-md bg-surface-container-low p-4 text-sm" style={{ color: 'var(--muted-foreground)' }}>{copyText('estateOverview.financialReportingIsRestrictedForThisWorkspaceRoleAsk')}</p>
                ) : financialQuery.isError ? (
                  <ErrorState message={financialQuery.error instanceof Error ? financialQuery.error.message : copyText('estateOverview.couldNotLoadFinancialData')} onRetry={() => financialQuery.refetch()} />
                ) : financialQuery.isLoading || !financial ? (
                  <div className="space-y-4" aria-busy="true"><Skeleton className="h-4 w-36" /><Skeleton className="h-36 w-full" /></div>
                ) : (
                  <>
                    <FinancialTrendChart months={financial.monthlyTrend} />
                    <div className="mt-5 grid gap-2 sm:grid-cols-3">
                      {[
                        { label: copyText('estateOverview.rentalIncome'), row: rentRow },
                        { label: copyText('common.serviceCharges'), row: serviceChargeRow },
                        { label: copyText('estateOverview.utilityRecoveries'), row: utilityRow },
                      ].map(({ label, row }) => (
                        <div key={label} className="rounded-md bg-surface-container-low/70 p-3">
                          <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>{label}</p>
                          <p className="mt-1 text-sm font-semibold tabular-nums" style={{ color: 'var(--text)' }}>{row ? compactNgn(row.collected) : financial.hasActivity ? '₦0' : copyText('estateOverview.notAvailable')}</p>
                          <p className="mt-1 text-[11px]" style={{ color: 'var(--muted-foreground)' }}>{row || financial.hasActivity ? copyText('estateOverview.ofBilled', { amount: compactNgn(row?.billed ?? 0) }) : copyText('estateOverview.noneRecorded')}</p>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 flex flex-wrap justify-between gap-2 border-t border-border/70 pt-3 text-xs">
                      <span style={{ color: 'var(--muted-foreground)' }}>{copyText('estateOverview.outstandingReceivables')} <strong className="ml-1 tabular-nums" style={{ color: 'var(--text)' }}>{financial.hasActivity ? compactNgn(financial.kpis.receivables) : copyText('estateOverview.notAvailable')}</strong></span>
                      <span style={{ color: 'var(--muted-foreground)' }}>{copyText('estateOverview.operatingExpenseDetailIsNotAvailableInThisDashboard')}</span>
                    </div>
                  </>
                )}
              </div>
            </section>

            <section className="grid gap-4 xl:grid-cols-12" aria-label={copyText('estateOverview.estateOperations')}>
              <div className="xl:col-span-5"><MaintenancePanel data={data} /></div>
              <div className={`${PANEL} p-5 xl:col-span-4`}>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold" style={{ color: 'var(--text)' }}>{copyText('estateOverview.safetyAndInspections')}</h2>
                    <p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>{copyText('estateOverview.openIncidentsAndRecordedBuildingInspections')}</p>
                  </div>
                  <ShieldCheck className="h-5 w-5 text-primary" />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-md bg-surface-container-low p-3"><p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>{copyText('estateOverview.openIncidents')}</p><p className="mt-1 text-xl font-semibold tabular-nums" style={{ color: 'var(--text)' }}>{data.permissions.canViewIncidents ? data.incidents.open : '—'}</p></div>
                  <div className="rounded-md bg-surface-container-low p-3"><p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>{copyText('estateOverview.inspectionsOverdue')}</p><p className="mt-1 text-xl font-semibold tabular-nums" style={{ color: 'var(--text)' }}>{data.permissions.canViewInspections ? data.inspections.overdue : '—'}</p></div>
                  <div className="rounded-md bg-surface-container-low p-3"><p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>{copyText('estateOverview.dueIn30Days')}</p><p className="mt-1 text-xl font-semibold tabular-nums" style={{ color: 'var(--text)' }}>{data.permissions.canViewInspections ? data.inspections.upcoming : '—'}</p></div>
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
                  <p className="mt-4 rounded-md bg-surface-container-low p-3 text-xs" style={{ color: 'var(--muted-foreground)' }}>{copyText('estateOverview.noFacilityIncidentRecordsAreLinkedToThisPortfolio')}</p>
                ) : (
                  <p className="mt-4 rounded-md bg-surface-container-low p-3 text-xs" style={{ color: 'var(--muted-foreground)' }}>{copyText('estateOverview.incidentRecordsAreRestrictedForThisWorkspaceRole')}</p>
                )}
                {data.permissions.canViewInspections && <Button asChild variant="outline" size="sm" className="mt-4 w-full gap-1">
                  <Link href="/dashboard/estate-manager/portfolio?tab=buildings">{copyText('estateOverview.reviewInspections')} <ArrowRight className="h-3.5 w-3.5" /></Link>
                </Button>}
              </div>
              <div className={`${PANEL} p-5 xl:col-span-3`}>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold" style={{ color: 'var(--text)' }}>{copyText('estateOverview.residentServices')}</h2>
                    <p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>{copyText('estateOverview.tenancyAndResidentRecordsCurrentlyLinkedToUnits')}</p>
                  </div>
                  {data.permissions.canViewTenants && <Button asChild variant="ghost" size="sm"><Link href="/dashboard/estate-manager/tenants" aria-label={copyText('estateOverview.viewTenants')}><ArrowRight className="h-4 w-4" /></Link></Button>}
                </div>
                {data.permissions.canViewTenants ? <>
                  <p className="text-3xl font-semibold tabular-nums" style={{ color: 'var(--text)' }}>{data.units.filter((unit) => unit.currentTenant).length}</p>
                  <p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>{copyText('estateOverview.activeTenantAssignments')}</p>
                </> : <p className="rounded-md bg-surface-container-low p-3 text-sm" style={{ color: 'var(--muted-foreground)' }}>{copyText('estateOverview.residentRecordsAreRestrictedForThisWorkspaceRole')}</p>}
                {data.permissions.canViewLeases && <div className="mt-4 rounded-md bg-surface-container-low p-3">
                  <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>{copyText('estateOverview.leasesEndingIn60Days')}</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums" style={{ color: 'var(--text)' }}>{expiringLeases.length}</p>
                </div>}
                {data.permissions.canViewTenants && <Button asChild variant="outline" size="sm" className="mt-4 w-full gap-1"><Link href="/dashboard/estate-manager/tenants">{copyText('estateOverview.openResidentDirectory')} <ArrowRight className="h-3.5 w-3.5" /></Link></Button>}
              </div>
            </section>

            {data.permissions.canViewShortletOperations && data.shortlets && <section className={`${PANEL} p-5`} aria-label={copyText('operations.shortletOperations')}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-accent"><CalendarDays className="h-4 w-4" aria-hidden="true" /></span>
                  <div>
                    <h2 className="text-base font-semibold" style={{ color: 'var(--text)' }}>{copyText('operations.shortletOperations')}</h2>
                    <p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>{copyText('estateOverview.guestReservationsAndTurnoversStaySeparateFromTenancyOperations')}</p>
                  </div>
                </div>
                <Button asChild variant="ghost" size="sm" className="gap-1"><Link href="/dashboard/estate-manager/shortlets">{copyText('estateOverview.openShortletWorkspace')} <ArrowRight className="h-3.5 w-3.5" /></Link></Button>
              </div>
              {data.shortlets.propertyCount === 0 ? (
                <EmptyPanel icon={CalendarDays} title={copyText('estateOverview.noShortletPropertiesLinked')} description={copyText('estateOverview.shortletActivityWillAppearHereWhenThisWorkspaceHas')} action={{ label: copyText('estateOverview.reviewShortletProperties'), href: '/dashboard/estate-manager/shortlets/properties' }} />
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
                  {[
                    { label: copyText('navigation.properties'), value: data.shortlets.propertyCount, detail: copyText('estateOverview.assignedShortletListings'), href: '/dashboard/estate-manager/shortlets/properties' },
                    { label: copyText('estateOverview.upcomingStays'), value: data.shortlets.upcomingReservations, detail: copyText('estateOverview.checkInWithin7Days'), href: '/dashboard/estate-manager/shortlets/reservations' },
                    { label: copyText('estateOverview.pendingReservations'), value: data.shortlets.pendingReservations, detail: copyText('estateOverview.awaitingReview'), href: '/dashboard/estate-manager/shortlets/reservations' },
                    { label: copyText('estateOverview.arrivalsToday'), value: data.shortlets.arrivalsToday, detail: copyText('estateOverview.guestCheckIns'), href: '/dashboard/estate-manager/shortlets/calendar' },
                    { label: copyText('estateOverview.departuresToday'), value: data.shortlets.departuresToday, detail: copyText('estateOverview.guestCheckOuts'), href: '/dashboard/estate-manager/shortlets/calendar' },
                    { label: copyText('estateOverview.turnoversToFinish'), value: data.shortlets.openTurnovers, detail: copyText('estateOverview.openHousekeepingTasks'), href: '/dashboard/estate-manager/shortlets/operations' },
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

            <section className="grid gap-4 lg:grid-cols-2" aria-label={copyText('estateOverview.upcomingOperationsAndActivity')}>
              <div className={`${PANEL} p-5`}>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div><h2 className="text-base font-semibold" style={{ color: 'var(--text)' }}>{copyText('estateOverview.upcomingOperations')}</h2><p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>{copyText('estateOverview.recordedInspectionsMaintenanceDatesAndTenancyDeadlines')}</p></div>
                  <CalendarDays className="h-5 w-5 text-primary" />
                </div>
                {upcomingItems.length === 0 ? (
                  <EmptyPanel icon={CalendarDays} title={data.permissions.canViewInspections || data.permissions.canViewMaintenance || data.permissions.canViewLeases ? copyText('estateOverview.noScheduledOperations') : copyText('estateOverview.scheduleDetailsRestricted')} description={data.permissions.canViewInspections || data.permissions.canViewMaintenance || data.permissions.canViewLeases ? copyText('estateOverview.recordedInspectionMaintenanceAndTenancyDatesWillAppearHere') : copyText('estateOverview.yourWorkspaceRoleDoesNotIncludeAccessToSchedule')} />
                ) : (
                  <ul className="divide-y divide-border/70">
                    {upcomingItems.map((item) => (
                      <li key={item.id}>
                        <Link href={item.href} className="flex items-center justify-between gap-3 py-3 transition-colors hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                          <span className="flex min-w-0 items-start gap-2.5"><Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><span className="min-w-0"><span className="block truncate text-sm font-medium" style={{ color: 'var(--text)' }}>{item.title}</span><span className="mt-0.5 block truncate text-xs" style={{ color: 'var(--muted-foreground)' }}>{item.location}</span></span></span>
                          <time className="shrink-0 text-xs tabular-nums" dateTime={item.date} style={{ color: 'var(--muted-foreground)' }}>{formatDate(item.date, locale)}</time>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className={`${PANEL} p-5`}>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div><h2 className="text-base font-semibold" style={{ color: 'var(--text)' }}>{copyText('estateOverview.recentBuildingActivity')}</h2><p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>{copyText('estateOverview.latestActivityRecordedAgainstManagedBuildings')}</p></div>
                  <Activity className="h-5 w-5 text-primary" />
                </div>
                {!data.permissions.canViewActivity ? (
                  <p className="rounded-md bg-surface-container-low p-4 text-sm" style={{ color: 'var(--muted-foreground)' }}>{copyText('estateOverview.activityDetailsAreRestrictedForThisWorkspaceRole')}</p>
                ) : data.activity.length === 0 ? (
                  <EmptyPanel icon={Activity} title={copyText('estateOverview.noActivityHasBeenLogged')} description={copyText('estateOverview.buildingUpdatesRecordedByTheOperationsWorkflowWillAppear')} />
                ) : (
                  <ol className="divide-y divide-border/70">
                    {data.activity.slice(0, 8).map((event) => (
                      <li key={event.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />
                        <div className="min-w-0 flex-1">
                          <Link href={`/dashboard/estate-manager/portfolio/buildings/${event.building.id}`} className="text-sm font-medium hover:underline" style={{ color: 'var(--text)' }}>{event.summary}</Link>
                          <p className="mt-0.5 truncate text-xs" style={{ color: 'var(--muted-foreground)' }}>{event.building.name} · {event.actorName ?? copyText('workspace.teamMember')} · {formatDate(event.createdAt, locale)}</p>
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
                <div><h2 className="text-base font-semibold" style={{ color: 'var(--text)' }}>{copyText('estateOverview.latestServiceChargeCycles')}</h2><p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>{copyText('estateOverview.recordedBillingAndPaymentStatusTheseAreServiceCharges')}</p></div>
                <Button asChild variant="ghost" size="sm" className="gap-1"><Link href="/dashboard/estate-manager/service-charges">{copyText('estateOverview.openServiceCharges')} <ArrowRight className="h-3.5 w-3.5" /></Link></Button>
              </div>
              {data.recentCharges.length === 0 ? (
                <EmptyPanel icon={Receipt} title={copyText('estateOverview.noServiceChargeRecordsYet')} description={copyText('estateOverview.serviceChargeCyclesWillAppearOnceABillingRecord')} action={{ label: copyText('estateOverview.openServiceCharges'), href: '/dashboard/estate-manager/service-charges' }} />
              ) : (
                <div className="overflow-x-auto">
                  <table className="em-charges w-full text-left text-sm">
                    <thead><tr className="border-b border-border bg-surface-container-low text-xs" style={{ color: 'var(--muted-foreground)' }}><th scope="col" className="px-3 py-3 font-medium">{copyText('estateOverview.cycle')}</th><th scope="col" className="px-3 py-3 font-medium">{copyText('common.property')}</th><th scope="col" className="px-3 py-3 font-medium">{copyText('common.amount')}</th><th scope="col" className="px-3 py-3 font-medium">{copyText('common.status')}</th><th scope="col" className="px-3 py-3 font-medium">{copyText('common.dueDate')}</th></tr></thead>
                    <tbody className="divide-y divide-border/70">
                      {data.recentCharges.map((charge) => (
                        <tr key={charge.id} className="hover:bg-surface-container-low/60">
                          <td className="whitespace-nowrap px-3 py-3 text-xs font-medium" style={{ color: 'var(--text)' }}>{charge.period}</td>
                          <td className="px-3 py-3 text-xs" style={{ color: 'var(--muted-foreground)' }}>{charge.listing?.title ?? '—'}</td>
                          <td className="whitespace-nowrap px-3 py-3 text-xs font-semibold tabular-nums" style={{ color: 'var(--text)' }}>{ngn(charge.amount, locale)}</td>
                          <td className="px-3 py-3"><Pill label={titleize(charge.status)} tone={CHARGE_STATUS_TONE[charge.status] ?? 'muted'} /></td>
                          <td className="whitespace-nowrap px-3 py-3 text-xs" style={{ color: 'var(--muted-foreground)' }}>{formatDate(charge.dueDate, locale)}{charge.paidAt ? ' ' + copyText('estateOverview.paidValue', { value: formatDate(charge.paidAt, locale) }) : ''}</td>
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
