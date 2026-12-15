'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowRight, RefreshCw, SearchX, type LucideIcon } from 'lucide-react';
import { csvCell } from '@/lib/tenant-payments';
import { AgentEmptyState } from './agent-ui';
import styles from './operations.module.css';

export { styles as ops };
export {
  AgentPageHeader,
  AgentSummary,
  AgentStatCard,
  ToolbarSearch,
  ToolbarSelect,
} from './agent-ui';

export function exportRecords(name: string, rows: (string | number)[][]) {
  const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  link.download = name + '-' + new Date().toISOString().slice(0, 10) + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function AssignmentsLink() {
  const copyText = useTranslations();

  return (
    <Link href="/dashboard/agent/properties" className={styles.link}>
      {copyText('workspace.viewAssignments')} <ArrowRight />
    </Link>
  );
}

export function ClearResults({ reset }: { reset: () => void }) {
  const copyText = useTranslations();

  return (
    <AgentEmptyState
      icon={<SearchX />}
      title={copyText('operations.noMatches')}
      description="Try another search or clear your filters."
      action={
        <button className={styles.secondary} onClick={reset}>
          {copyText('common.clearFilters')}
        </button>
      }
    />
  );
}

export function Refresh({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  const copyText = useTranslations();

  return (
    <button type="button" disabled={busy} onClick={onClick} className={styles.secondary}>
      <RefreshCw className={busy ? 'motion-safe:animate-spin' : ''} /> {copyText('common.refresh')}
    </button>
  );
}

export function LoadingRows() {
  return (
    <div role="status" className="space-y-4 p-5 motion-safe:animate-pulse">
      <span className="sr-only">Loading records…</span>
      {[0, 1, 2].map((n) => (
        <div className="flex items-center gap-4" key={n}>
          <div className="h-10 w-10 rounded-lg bg-[var(--tint)]" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-1/2 rounded bg-[var(--divider)]" />
            <div className="h-2 w-1/3 rounded bg-[var(--divider)]" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function LoadError({ message, retry }: { message: string; retry: () => void }) {
  const copyText = useTranslations();

  return (
    <div className={styles.row} role="alert">
      <p>{message}</p>
      <button className={styles.secondary} onClick={retry}>
        {copyText('common.tryAgain')}
      </button>
    </div>
  );
}

export function Blank({
  icon: Icon,
  title,
  children,
  action,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className={styles.blank}>
      <svg
        viewBox="0 0 200 112"
        className={styles.scene}
        aria-hidden="true"
        fill="none"
        stroke="#286b59"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="99" cy="56" r="54" fill="#c2efdb" stroke="none" />
        <g stroke="#72b69e">
          <path d="M14 46h37m-29-5h13m98-14h38m-28 5h40M19 101h164M8 101h5m175 0h5M41 20h8m-4-4v8m112 22h8m-4-4v8" />
          <circle cx="27" cy="68" r="2" />
          <circle cx="140" cy="12" r="2" />
        </g>
        <rect
          x="64"
          y="19"
          width="70"
          height="82"
          rx="7"
          fill="#5faf92"
          transform="rotate(8 99 60)"
        />
        <rect x="58" y="18" width="72" height="83" rx="6" fill="#f5fff9" />
        <rect x="77" y="12" width="34" height="12" rx="4" fill="#81d6af" />
        <path d="M73 79h42m-42 8h26" stroke="#7fbaa4" strokeWidth="3" />
        <Icon x="76" y="33" width="36" height="36" color="#137350" strokeWidth="1.5" />
        <path d="M44 84Q23 81 25 63q16 2 19 21" fill="#75caa7" />
        <path d="M44 85q-11-17 6-32 9 16-6 32" fill="#abe9bf" />
        <path d="M32 83h23l-4 18H36z" fill="#f6cc83" />
        <path d="M133 96l8-20 18-17 9 9-18 18-16 11z" fill="#fff8e9" />
        <path d="M141 76l22-22q4-4 9 1t0 9l-22 22z" fill="#f6cc83" />
        <path d="M158 59l9 10m-28 19 5 4" />
      </svg>
      <h2>{title}</h2>
      <p>{children}</p>
      {action}
    </div>
  );
}

export function Pagination({
  page,
  pages,
  change,
}: {
  page: number;
  pages: number;
  change: (p: number) => void;
}) {
  const copyText = useTranslations();

  return pages > 1 ? (
    <div className={styles.footer}>
      <button className={styles.secondary} disabled={page <= 1} onClick={() => change(page - 1)}>
        {copyText('common.previous')}
      </button>
      <span aria-live="polite">
        {copyText('common.page')} {page} of {pages}
      </span>
      <button
        className={styles.secondary}
        disabled={page >= pages}
        onClick={() => change(page + 1)}
      >
        {copyText('common.next')}
      </button>
    </div>
  ) : null;
}
