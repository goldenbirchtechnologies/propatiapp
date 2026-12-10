import type { ReactNode } from 'react';
import { CheckCircle2, Clock3, Info, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

export type AccountStatus =
  | 'verified'
  | 'pending'
  | 'processing'
  | 'review'
  | 'attention'
  | 'rejected'
  | 'not_started'
  | 'active'
  | 'neutral';

const statusStyles: Record<AccountStatus, string> = {
  verified: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300',
  active: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300',
  pending: 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-blue-300',
  processing: 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-blue-300',
  review: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
  attention: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
  rejected: 'border-red-200 bg-red-50 text-red-800 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-300',
  not_started: 'border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-400',
  neutral: 'border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-400',
};

const statusIcons: Record<AccountStatus, typeof CheckCircle2> = {
  verified: CheckCircle2,
  active: CheckCircle2,
  pending: Clock3,
  processing: Clock3,
  review: Clock3,
  attention: Info,
  rejected: XCircle,
  not_started: Clock3,
  neutral: Info,
};

export function StatusPill({ status, children }: { status: AccountStatus; children: ReactNode }) {
  const Icon = statusIcons[status];
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold', statusStyles[status])}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {children}
    </span>
  );
}

export function AccountPageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4 border-b border-zinc-200 pb-6 dark:border-white/[0.08] sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="mb-2 text-xs font-semibold tracking-[0.12em] text-emerald-700 dark:text-emerald-400">{eyebrow}</p>}
        <h1 className="text-[1.65rem] font-semibold tracking-[-0.02em] text-zinc-950 dark:text-white">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">{description}</p>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function AccountSection({
  title,
  description,
  action,
  children,
  className,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-white/[0.08] dark:bg-zinc-900/60', className)}>
      <div className="flex flex-col gap-3 border-b border-zinc-200 px-5 py-4 dark:border-white/[0.08] sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">{title}</h2>
          {description && <p className="mt-1 max-w-2xl text-xs leading-5 text-zinc-500 dark:text-zinc-400">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function MetricTile({ label, value, note, tone = 'neutral' }: { label: string; value: ReactNode; note?: string; tone?: 'neutral' | 'green' | 'amber' | 'blue' }) {
  const tones = {
    neutral: 'text-zinc-950 dark:text-white',
    green: 'text-emerald-700 dark:text-emerald-300',
    amber: 'text-amber-700 dark:text-amber-300',
    blue: 'text-blue-700 dark:text-blue-300',
  };
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/[0.08] dark:bg-zinc-900/60">
      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{label}</p>
      <p className={cn('mt-2 text-xl font-semibold tabular-nums tracking-tight', tones[tone])}>{value}</p>
      {note && <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{note}</p>}
    </div>
  );
}

export function ProgressBar({ value, label }: { value: number; label?: string }) {
  const safe = Math.min(100, Math.max(0, Math.round(value)));
  return (
    <div>
      {label && <div className="mb-2 flex items-center justify-between gap-3 text-xs"><span className="font-medium text-zinc-700 dark:text-zinc-300">{label}</span><span className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">{safe}%</span></div>}
      <div className="h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-white/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={safe} aria-label={label || 'Progress'}>
        <div className="h-full rounded-full bg-emerald-600 transition-[width] duration-200 dark:bg-emerald-400" style={{ width: `${safe}%` }} />
      </div>
    </div>
  );
}

export function UnavailableState({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-dashed border-zinc-300 bg-zinc-50/70 p-4 dark:border-white/10 dark:bg-white/[0.03]">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" aria-hidden="true" />
      <div>
        <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">{title}</p>
        <p className="mt-1 text-xs leading-5 text-zinc-500 dark:text-zinc-400">{description}</p>
      </div>
    </div>
  );
}
