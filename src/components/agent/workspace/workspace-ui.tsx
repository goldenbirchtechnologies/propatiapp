import { useTranslations, useLocale } from 'next-intl';
import * as React from 'react';
import Link from 'next/link';
import styles from './agent.module.css';
import { Lock, ShieldCheck, type LucideIcon } from 'lucide-react';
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
    <section className={cn(styles.panel, className)}>
      {(title || action) && (
        <header className={styles.sectionTitle}>
          <div>
            {title && <h2>{title}</h2>}
            {description && <p>{description}</p>}
          </div>
          {action}
        </header>
      )}
      <div className={styles.body}>{children}</div>
    </section>
  );
}

export function MetricBand({
  items,
}: {
  items: Array<{ label: string; value: React.ReactNode; icon: LucideIcon }>;
}) {
  return (
    <dl className={cn(styles.panel, styles.band)}>
      {items.map(({ label, value, icon: Icon }) => (
        <div key={label}>
          <dt>
            <Icon size={16} aria-hidden />
            {label}
          </dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ActivityList({
  events,
}: {
  events: { id: string; title: string; description: string; at: string }[];
}) {
  const regionTag = useLocale() + '-NG';

  if (!events.length) return <p className={styles.muted}>No activity recorded yet.</p>;
  return (
    <ol className="space-y-5">
      {events.map((event) => (
        <li key={event.id} className="flex gap-3">
          <span
            aria-hidden
            className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-emerald-600 ring-4 ring-emerald-500/10"
          />
          <div className="flex-1">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <strong className="font-semibold">{event.title}</strong>
              <time className="text-xs text-muted-foreground" dateTime={event.at}>
                {new Date(event.at).toLocaleDateString(regionTag, {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </time>
            </div>
            <p className={styles.muted}>{event.description}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function InfoGrid({
  items,
}: {
  items: { label: string; value: React.ReactNode; hint?: string }[];
}) {
  const copyText = useTranslations();

  return (
    <dl className={styles.info}>
      {items.map((item) => (
        <div key={item.label}>
          <dt>{item.label}</dt>
          <dd>
            {item.value == null || item.value === '' || item.value === 'Not provided' ? (
              <span className={styles.unknown} aria-label={copyText('common.notProvided')}>
                —
              </span>
            ) : (
              item.value
            )}
          </dd>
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

export function ReadOnlyNotice({
  message = 'You have view-only access to this section.',
}: {
  message?: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-[10px] bg-[var(--tint)] px-4 py-3 text-[13px] text-[var(--ink)]">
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
      <Link href="/dashboard/agent/properties" className={cn('mt-5', styles.primary)}>
        Back to managed properties
      </Link>
    </div>
  );
}

export function StatusPill({
  tone,
  children,
}: {
  tone: 'success' | 'warning' | 'danger' | 'neutral' | 'info';
  children: React.ReactNode;
}) {
  const tones: Record<typeof tone, string> = {
    success: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    warning: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30',
    danger: 'bg-red-500/10 text-red-600 dark:text-red-300 border-red-500/30',
    neutral:
      'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700',
    info: 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-[6px] px-2 py-1 text-[11px] font-semibold leading-tight',
        tones[tone]
      )}
    >
      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" aria-hidden />
      {typeof children === 'string' ? children.charAt(0).toUpperCase() + children.slice(1) : children}
    </span>
  );
}

export function StatLine({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className={styles.line}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

export function statusTone(
  value: string | null | undefined
): 'success' | 'warning' | 'danger' | 'neutral' | 'info' {
  const normalized = (value ?? '').toLowerCase();
  if (['active', 'verified', 'approved', 'occupied', 'completed', 'paid'].includes(normalized))
    return 'success';
  if (
    ['pending', 'pending_approval', 'submitted', 'draft', 'notice_given', 'maintenance'].includes(
      normalized
    )
  )
    return 'warning';
  if (['rejected', 'suspended', 'terminated', 'revoked', 'expired', 'unavailable'].includes(normalized))
    return 'danger';
  if (['available', 'vacant', 'published', 'confirmed', 'scheduled'].includes(normalized)) return 'info';
  return 'neutral';
}
