'use client';

import biz from '@/components/agent/workspace/business.module.css';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

// ─── Surfaces ─────────────────────────────────────────────────────────────────

export function AgentCard({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        biz.panel,
        'rounded-xl border border-zinc-200/80 bg-white dark:border-white/[0.08] dark:bg-zinc-900',
        className
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export function AgentCardHeader({
  title,
  subtitle,
  icon,
  action,
}: {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 border-b border-zinc-200 bg-zinc-50/60 px-5 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-white/[0.08] dark:bg-zinc-800/50">
      <div className="flex min-w-0 items-center gap-2">
        {icon ? <span className="text-primary dark:text-[#4edea3]">{icon}</span> : null}
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold text-zinc-900 dark:text-white">{title}</h2>
          {subtitle ? <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">{subtitle}</p> : null}
        </div>
      </div>
      {action}
    </div>
  );
}

// ─── Stat tile ───────────────────────────────────────────────────────────────

export function AgentSummary({ children, label = 'Overview' }: { children: ReactNode; label?: string }) {
  return (
    <section aria-label={label} className={biz.summary}>
      <div className={biz.strip}>{children}</div>
    </section>
  );
}

export function AgentStatCard({
  label,
  value,
  sublabel,
  icon,
  accent = 'emerald',
  trailing,
  onClick,
}: {
  label: string;
  value: ReactNode;
  sublabel?: ReactNode;
  icon?: ReactNode;
  accent?: 'emerald' | 'amber' | 'red' | 'neutral';
  trailing?: ReactNode;
  onClick?: () => void;
}) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className={biz.metric} data-tone={accent} onClick={onClick} type={onClick ? 'button' : undefined}>
      <div className={biz.metricTitle}>
        {icon && <span aria-hidden>{icon}</span>}
        {label}
      </div>
      <strong>{value}</strong>
      {sublabel != null && <div className={biz.metricNote}>{sublabel}</div>}
      {trailing}
    </Tag>
  );
}

// ─── Segmented control ───────────────────────────────────────────────────────

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: { value: T; label: string; icon?: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'inline-flex items-center gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800',
        className
      )}
      role="tablist"
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors',
              active
                ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-white'
                : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'
            )}
          >
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

// ─── Filter chip / pill ──────────────────────────────────────────────────────

export function FilterPill({
  active,
  onClick,
  children,
  count,
}: {
  active?: boolean;
  onClick?: () => void;
  children: ReactNode;
  count?: number;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
        active
          ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-200'
          : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700'
      )}
    >
      <span>{children}</span>
      {count !== undefined ? (
        <span
          className={cn(
            'rounded-full px-1.5 py-0.5 font-mono-numeric text-[11px]',
            active
              ? 'bg-white/60 text-emerald-800 dark:bg-zinc-900/20 dark:text-emerald-100'
              : 'bg-zinc-200 text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300'
          )}
        >
          {count}
        </span>
      ) : null}
    </button>
  );
}

// ─── Badge ────────────────────────────────────────────────────────────────────

export function ToneBadge({
  children,
  className,
  dot,
}: {
  children: ReactNode;
  className?: string;
  dot?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
        className
      )}
    >
      {dot ? <span className={cn('h-1.5 w-1.5 rounded-full', dot)} /> : null}
      {children}
    </span>
  );
}

// ─── Table shell ──────────────────────────────────────────────────────────────

export function AgentTableWrap({ children }: { children: ReactNode }) {
  return (
    <AgentCard className="overflow-hidden">
      <div className="overflow-x-auto">{children}</div>
    </AgentCard>
  );
}

export function AgentTh({ children, className, ...rest }: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      className={cn('px-4 py-3 text-left text-xs font-medium text-zinc-500 dark:text-zinc-400', className)}
      {...rest}
    >
      {children}
    </th>
  );
}

export function AgentTd({ children, className, ...rest }: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td
      className={cn('px-4 py-3.5 align-middle text-sm text-zinc-900 dark:text-white', className)}
      {...rest}
    >
      {children}
    </td>
  );
}

// ─── Empty state ──────────────────────────────────────────────────────────────

export function AgentEmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className={biz.empty}>
      {icon && <span aria-hidden>{icon}</span>}
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action && <div>{action}</div>}
    </div>
  );
}

/** Shared compact header for the Clients & Deals workspaces. */
export function AgentPageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className={biz.heading}>
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className={biz.actions}>{actions}</div>}
    </header>
  );
}

// ─── Toolbar controls ────────────────────────────────────────────────────────

export function ToolbarSearch({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <div className="relative flex-1">
      <svg
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500 dark:text-zinc-500"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.35-4.35" />
      </svg>
      <input
        type="search"
        aria-label={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 pl-9 pr-3 text-sm text-zinc-900 outline-none transition-colors placeholder:text-zinc-500 focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/20 dark:border-white/[0.08] dark:bg-zinc-800/50 dark:text-white dark:placeholder:text-zinc-500 dark:focus:border-primary dark:focus:bg-zinc-900"
      />
    </div>
  );
}

export function ToolbarSelect({
  value,
  onChange,
  options,
  className,
  ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  className?: string;
  ariaLabel: string;
}) {
  return (
    <div className={cn('relative min-w-0', className)}>
      <select
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 w-full appearance-none rounded-lg border border-zinc-200 bg-zinc-50 px-3 pr-8 [background-image:none] text-[13px] font-medium text-zinc-900 outline-none transition-colors focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/20 dark:border-white/[0.08] dark:bg-zinc-800/50 dark:text-white dark:focus:border-primary dark:focus:bg-zinc-900"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      <svg
        className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </div>
  );
}

// ─── Buttons ──────────────────────────────────────────────────────────────────

export function PrimaryAction({
  children,
  icon,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <button
      type="button"
      className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-4 text-[13px] font-semibold text-white shadow-sm transition-all hover:bg-[var(--sovereign-hover)] active:scale-[0.98] dark:bg-primary dark:text-zinc-900 dark:hover:bg-[#4edea3]"
      {...rest}
    >
      {icon}
      <span>{children}</span>
    </button>
  );
}

export function SecondaryAction({
  children,
  icon,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <button
      type="button"
      className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-4 text-[13px] font-medium text-zinc-900 shadow-sm transition-colors hover:bg-zinc-50 dark:border-white/[0.08] dark:bg-zinc-900 dark:text-white dark:hover:bg-zinc-800"
      {...rest}
    >
      {icon}
      <span>{children}</span>
    </button>
  );
}
