import * as React from 'react';
import Link from 'next/link';
import { Lock, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';

export function SectionCard({
  title,
  description,
  action,
  children,
  className,
}: {
  title?: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('rounded-xl border border-zinc-200 bg-white dark:border-[#27272a] dark:bg-[#121214]', className)}>
      {(title || action) && (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-200 px-5 py-4 dark:border-[#27272a]">
          <div>
            {title && <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">{title}</h2>}
            {description && <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{description}</p>}
          </div>
          {action}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function InfoGrid({ items }: { items: { label: string; value: React.ReactNode; hint?: string }[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((item) => (
        <div key={item.label}>
          <dt className="text-[11px] font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">{item.label}</dt>
          <dd className="mt-1 text-sm text-zinc-900 dark:text-zinc-100">{item.value || <span className="text-zinc-400">Not provided</span>}</dd>
          {item.hint && <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-500">{item.hint}</p>}
        </div>
      ))}
    </dl>
  );
}

export function RestrictedNotice({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-amber-800 dark:text-amber-200">
      <Lock className="mt-0.5 h-4 w-4 shrink-0" />
      <p>{message}</p>
    </div>
  );
}

export function ReadOnlyNotice({ message = 'You have view-only access to this section.' }: { message?: string }) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm text-zinc-600 dark:border-[#27272a] dark:bg-zinc-900/60 dark:text-zinc-400">
      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
      <p>{message}</p>
    </div>
  );
}

export function AccessRestricted({ title, description }: { title: string; description: string }) {
  return (
    <div className="mx-auto max-w-lg rounded-xl border border-zinc-200 bg-white p-8 text-center dark:border-[#27272a] dark:bg-[#121214]">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-900">
        <Lock className="h-5 w-5 text-zinc-500" />
      </div>
      <h1 className="text-lg font-semibold text-zinc-900 dark:text-white">{title}</h1>
      <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">{description}</p>
      <Link
        href="/dashboard/agent/properties"
        className="mt-5 inline-flex h-9 items-center rounded-lg bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-500"
      >
        Back to managed properties
      </Link>
    </div>
  );
}

export function StatusPill({ tone, children }: { tone: 'success' | 'warning' | 'danger' | 'neutral' | 'info'; children: React.ReactNode }) {
  const tones: Record<typeof tone, string> = {
    success: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    warning: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30',
    danger: 'bg-red-500/10 text-red-600 dark:text-red-300 border-red-500/30',
    neutral: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700',
    info: 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30',
  };
  return <span className={cn('inline-flex h-5 items-center rounded-full border px-2 text-xs font-medium capitalize', tones[tone])}>{children}</span>;
}

export function StatLine({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-zinc-100 py-2 last:border-0 dark:border-zinc-800/70">
      <span className="text-sm text-zinc-500 dark:text-zinc-400">{label}</span>
      <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{value}</span>
    </div>
  );
}

export function statusTone(value: string | null | undefined): 'success' | 'warning' | 'danger' | 'neutral' | 'info' {
  const normalized = (value ?? '').toLowerCase();
  if (['active', 'verified', 'approved', 'occupied', 'completed', 'paid'].includes(normalized)) return 'success';
  if (['pending', 'pending_approval', 'submitted', 'draft', 'notice_given', 'maintenance'].includes(normalized)) return 'warning';
  if (['rejected', 'suspended', 'terminated', 'revoked', 'expired', 'unavailable'].includes(normalized)) return 'danger';
  if (['available', 'vacant', 'published', 'confirmed', 'scheduled'].includes(normalized)) return 'info';
  return 'neutral';
}
