'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, type ComponentType, type ReactNode } from 'react';
import Link from 'next/link';
import { ChevronRight, Inbox, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { PortfolioTab } from './types';

export function formatNaira(value: number | string | null | undefined, compact = false) {
  const amount = Number(value || 0);
  if (compact && amount >= 1_000_000_000) return `₦${(amount / 1_000_000_000).toFixed(1)}B`;
  if (compact && amount >= 1_000_000) return `₦${(amount / 1_000_000).toFixed(1)}M`;
  if (compact && amount >= 1_000) return `₦${(amount / 1_000).toFixed(0)}k`;
  return `₦${amount.toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;
}

export function formatDate(value?: string | Date | null, options?: Intl.DateTimeFormatOptions) {
  if (!value) return 'Not set';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not set';
  return date.toLocaleDateString('en-NG', options || { day: 'numeric', month: 'short', year: 'numeric' });
}

export function relativeTime(value?: string | Date | null) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  const diff = Date.now() - date.getTime();
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(date, { day: 'numeric', month: 'short' });
}

export function titleCase(value?: string | null) {
  if (!value) return 'Not set';
  return value.replace(/[_-]/g, ' ').replace(/\b\w/g, (character) => character.toUpperCase());
}

type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const TONE_CLASSES: Record<Tone, string> = {
  success: 'border-primary/20 bg-primary/10 text-primary dark:text-[#4edea3]',
  warning: 'border-amber-500/20 bg-amber-500/10 text-amber-800 dark:text-amber-300',
  danger: 'border-red-500/20 bg-red-500/10 text-red-700 dark:text-red-300',
  info: 'border-sky-500/20 bg-sky-500/10 text-sky-700 dark:text-sky-300',
  neutral: 'border-border bg-muted text-muted-foreground',
};

export function StatusPill({ value, tone }: { value: string; tone?: Tone }) {
  const normalised = value.toLowerCase();
  const inferred: Tone = tone || (
    ['occupied', 'active', 'operational', 'available', 'completed', 'resolved', 'closed', 'verified', 'published'].includes(normalised)
      ? 'success'
      : /maintenance|reserved|draft|pending|notice/.test(normalised)
        ? 'warning'
        : /archived|inactive|expired|unavailable|suspended|rejected/.test(normalised)
          ? 'danger'
          : /inspection|review|scheduled/.test(normalised)
            ? 'info'
            : 'neutral'
  );
  return (
    <span className={cn('em-state inline-flex min-h-6 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold', TONE_CLASSES[inferred])}>
      {titleCase(value.toLowerCase())}
    </span>
  );
}

type MetricCardProps = {
  label: string;
  value: string;
  detail?: string;
  icon: ComponentType<{ className?: string }>;
  onClick?: () => void;
  tone?: Tone;
};

export function MetricCard({ label, value, detail, icon: Icon, onClick, tone = 'neutral' }: MetricCardProps) {
  const content = (
    <>
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        <Icon className={cn('h-4 w-4', tone === 'success' ? 'text-primary' : tone === 'warning' ? 'text-amber-600' : tone === 'danger' ? 'text-red-600' : 'text-muted-foreground')} />
      </div>
      <div className="mt-3 flex items-end justify-between gap-3">
        <span className="font-mono text-2xl font-semibold tracking-tight text-foreground tabular-nums">{value}</span>
        {detail && <span className="pb-0.5 text-right text-[11px] leading-4 text-muted-foreground">{detail}</span>}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="group min-h-24 rounded-xl border border-border bg-card p-4 text-left transition-colors hover:border-primary/35 hover:bg-primary/[0.025] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {content}
        <span className="mt-2 flex items-center gap-1 text-[11px] font-medium text-primary opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          Open records <ChevronRight className="h-3 w-3" />
        </span>
      </button>
    );
  }

  return <div className="min-h-24 rounded-xl border border-border bg-card p-4">{content}</div>;
}

type EmptyStateProps = {
  icon?: ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: ReactNode;
  compact?: boolean;
};

export function EmptyState({ icon: Icon = Inbox, title, description, action, compact = false }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card px-6 text-center', compact ? 'py-10' : 'py-16')}>
      <span className="grid h-10 w-10 place-items-center rounded-lg border border-border bg-muted text-muted-foreground">
        <Icon className="h-5 w-5" />
      </span>
      <h3 className="mt-4 text-sm font-semibold text-foreground">{title}</h3>
      <p className="mt-1.5 max-w-lg text-sm leading-6 text-muted-foreground">{description}</p>
      {action && <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{action}</div>}
    </div>
  );
}

export function LoadingPanel({ rows = 5 }: { rows?: number }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card" aria-busy="true" aria-label="Loading records">
      <div className="h-12 border-b border-border bg-muted/50" />
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="grid grid-cols-[minmax(0,1fr)_120px_120px] gap-4 border-b border-border px-5 py-4 last:border-0">
          <div className="h-4 w-3/5 animate-pulse rounded bg-muted" />
          <div className="h-4 w-20 animate-pulse rounded bg-muted" />
          <div className="h-4 w-24 animate-pulse rounded bg-muted" />
        </div>
      ))}
    </div>
  );
}

export function ErrorPanel({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const copyText = useTranslations();

  return (
    <div role="alert" className="rounded-xl border border-red-500/25 bg-red-500/[0.045] p-6 text-center">
      <p className="text-sm font-semibold text-foreground">This section could not be loaded</p>
      <p className="mt-1 text-sm text-muted-foreground">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-card px-3.5 text-sm font-medium text-foreground hover:bg-muted"
        >
          <RefreshCw className="h-4 w-4" /> {copyText('common.retry')}
        </button>
      )}
    </div>
  );
}

export const primaryButtonClass =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-btn bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-[var(--accent2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50';

export const secondaryButtonClass =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-btn border border-border bg-card px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50';

export const fieldClass =
  'min-h-10 w-full rounded-btn border border-border bg-background px-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15';

export const labelClass = 'mb-1.5 block text-xs font-semibold text-foreground';

const TAB_LABELS: Record<PortfolioTab, string> = {
  portfolio: 'Overview',
  buildings: 'Buildings',
  units: 'Units & spaces',
  listings: 'Listings',
};

export function WorkspaceTabs({
  active,
  counts,
  onChange,
}: {
  active: PortfolioTab;
  counts?: Partial<Record<PortfolioTab, number>>;
  onChange: (tab: PortfolioTab) => void;
}) {
  const copyText = useTranslations();

  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const selected = strip.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]');
    if (selected && strip.current) {
      strip.current.scrollLeft = selected.offsetLeft - (strip.current.clientWidth - selected.offsetWidth) / 2;
    }
  }, [active, counts]);
  const tabs = Object.keys(TAB_LABELS) as PortfolioTab[];
  return (
    <nav aria-label="Property portfolio sections" className="-mx-px border-b border-border">
      <div ref={strip} className="relative flex min-w-full items-stretch overflow-x-auto">
        <div className="flex items-stretch" role="tablist">
        {tabs.map((tab) => {
          const selected = tab === active;
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              aria-controls={`${tab}-panel`}
              id={`${tab}-tab`}
              onClick={() => onChange(tab)}
              onKeyDown={(event) => {
                const index = tabs.indexOf(tab);
                if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
                  event.preventDefault();
                  const direction = event.key === 'ArrowRight' ? 1 : -1;
                  const target = tabs[(index + direction + tabs.length) % tabs.length];
                  onChange(target);
                  document.getElementById(`${target}-tab`)?.focus();
                }
              }}
              className={cn(
                'relative inline-flex min-h-12 shrink-0 items-center justify-center gap-2 px-4 text-sm font-medium transition-colors first:pl-1 last:pr-1 sm:px-6',
                selected
                  ? 'text-primary'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {TAB_LABELS[tab]}
              {counts?.[tab] !== undefined && (
                <span className={cn(
                  'rounded-full px-2 py-0.5 font-mono text-[10px] tabular-nums',
                  selected ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground',
                )}>
                  {counts[tab]}
                </span>
              )}
              <span
                aria-hidden="true"
                className={cn(
                  'absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-primary transition-opacity',
                  selected ? 'opacity-100' : 'opacity-0',
                )}
              />
            </button>
          );
        })}
        </div>
        <Link href="/dashboard/estate-manager/bulk-import" className="inline-flex min-h-12 shrink-0 items-center px-4 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-6">{copyText('navigation.bulkImport')}</Link>
        <Link href="/dashboard/estate-manager/electricity" className="inline-flex shrink-0 items-center text-sm text-muted-foreground">{copyText('navigation.electricity')}</Link>
      </div>
    </nav>
  );
}

export function WorkspaceLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={secondaryButtonClass}>
      {children}
    </Link>
  );
}
