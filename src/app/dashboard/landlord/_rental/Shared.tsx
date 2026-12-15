'use client';

import { useTranslations } from 'next-intl';
import { useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  RefreshCw,
  type LucideIcon,
} from 'lucide-react';
import { csvCell } from '@/lib/tenant-payments';
import { s } from '../_portfolio/Workspace';
import r from './rental.module.css';

export function Export({
  name,
  rows,
  title = 'Export CSV',
}: {
  name: string;
  rows: unknown[][];
  title?: string;
}) {
  function download() {
    const text = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(
      new Blob(['\uFEFF', text], { type: 'text/csv;charset=utf-8;' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = name + '.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <button className={s.btn} disabled={rows.length < 2} onClick={download}>
      <Download size={16} />
      {title}
    </button>
  );
}

export function Filter({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <label className={s.select}>
      <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>
        {children}
      </select>
      <ChevronDown size={15} />
    </label>
  );
}

export function Blank({
  icon: Icon,
  title,
  detail,
  children,
}: {
  icon: LucideIcon;
  title: string;
  detail: string;
  children?: ReactNode;
}) {
  return (
    <div className={r.blank}>
      <div className={r.sketch} aria-hidden>
        <svg width="120" height="78" viewBox="0 0 120 78" fill="none" stroke="currentColor">
          <ellipse cx="60" cy="69" rx="42" ry="4" fill="var(--subtle)" stroke="none" />
          <path d="M12 43h9m-4-4v8m79-31h9m-4-5v10M30 15h5m-2-3v6" opacity=".55" />
          <rect
            x="33"
            y="14"
            width="52"
            height="49"
            rx="11"
            transform="rotate(-14 59 38)"
            fill="var(--tint)"
            stroke="var(--aqua)"
          />
          <rect
            x="35"
            y="12"
            width="51"
            height="53"
            rx="11"
            fill="var(--paper)"
            stroke="var(--active)"
            strokeWidth="1.4"
          />
          <circle cx="98" cy="54" r="3" fill="var(--aqua)" stroke="none" />
        </svg>
        <Icon size={26} strokeWidth={1.65} />
      </div>
      <h2>{title}</h2>
      <p>{detail}</p>
      {children}
    </div>
  );
}

export function Unavailable() {
  const copyText = useTranslations();

  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div role="alert" className={s.panel}>
      <Blank
        icon={RefreshCw}
        title="Payments unavailable"
        detail="We couldn’t load your transactions. Please try again."
      >
        <button className={s.btn} disabled={pending} onClick={() => start(() => router.refresh())}>
          {pending ? 'Trying again…' : copyText('common.retry')}
        </button>
      </Blank>
    </div>
  );
}

export function Segments({
  items,
  value,
  onChange,
}: {
  items: { label: string; value: string; count: number }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className={r.segments}>
      {items.map((item) => (
        <button
          key={item.value}
          aria-pressed={value === item.value}
          onClick={() => onChange(item.value)}
        >
          {item.label} <span>{item.count}</span>
        </button>
      ))}
    </div>
  );
}

export const pageSize = 10;
export function Pager({
  total,
  page,
  setPage,
}: {
  total: number;
  page: number;
  setPage: (page: number) => void;
}) {
  const copyText = useTranslations();

  if (total <= pageSize) return null;
  return (
    <div className={r.pager}>
      <span>
        {(page - 1) * pageSize + 1}–{Math.min(total, page * pageSize)} of {total}
      </span>
      <button
        className={s.btn}
        aria-label={copyText('common.previousPage')}
        disabled={page <= 1}
        onClick={() => setPage(page - 1)}
      >
        <ChevronLeft size={16} />
      </button>
      <button
        className={s.btn}
        aria-label={copyText('common.nextPage')}
        disabled={page * pageSize >= total}
        onClick={() => setPage(page + 1)}
      >
        <ChevronRight size={16} />
      </button>
    </div>
  );
}
