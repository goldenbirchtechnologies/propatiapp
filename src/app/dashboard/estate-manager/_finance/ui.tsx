import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Download, RefreshCw, Search, type LucideIcon } from 'lucide-react';
import './finance.css';

export const base = '/dashboard/estate-manager';

export function Heading({
  title,
  description,
  children,
}: {
  title: string;
  description: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="em-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children && <div className="ef-actions">{children}</div>}
    </header>
  );
}

export function ExportButton({ onClick, disabled }: { onClick: () => void; disabled: boolean }) {
  const copyText = useTranslations();

  return (
    <button className="ef-btn" disabled={disabled} onClick={onClick}>
      <Download />
      {copyText('common.exportCsv')}
    </button>
  );
}

export function Refresh({ onClick }: { onClick: () => void }) {
  const copyText = useTranslations();

  return (
    <button className="ef-btn" onClick={onClick}>
      <RefreshCw />
      {copyText('common.refresh')}
    </button>
  );
}

export function Metric({
  icon: Icon,
  label,
  value,
  hint,
  tone,
  href,
}: {
  icon: LucideIcon;
  label: string;
  value: string | number;
  hint?: ReactNode;
  tone?: 'good' | 'warning' | 'bad';
  href?: string;
}) {
  const body = (
    <>
      <span>
        <Icon size={16} data-tone={tone} />
        {label}
        {href && <ArrowUpRight size={15} />}
      </span>
      <strong title={String(value)}>{value}</strong>
      {hint && <small>{hint}</small>}
    </>
  );
  return href ? <Link href={href}>{body}</Link> : <div>{body}</div>;
}

export function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (query: string) => void;
  placeholder: string;
}) {
  return (
    <label className="ef-search">
      <Search size={16} aria-hidden />
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

export function Filters<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly (readonly [T, string, number])[];
  value: T;
  onChange: (value: T) => void;
}) {
  const copyText = useTranslations();

  return (
    <div className="ef-tabs" role="group" aria-label={copyText('workspace.filterByStatus')}>
      {options.map(([key, label, count]) => (
        <button key={key} aria-pressed={value === key} onClick={() => onChange(key)}>
          {label}
          <span>{count}</span>
        </button>
      ))}
    </div>
  );
}

export function Empty({
  icon: Icon,
  title,
  children,
  reset,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  reset?: () => void;
}) {
  const copyText = useTranslations();

  return (
    <div className="ef-empty">
      <div aria-hidden>
        <span>{reset ? <Search /> : <Icon />}</span>
      </div>
      <h3>{reset ? copyText('operations.noMatchingRecords') : title}</h3>
      {reset ? (
        <>
          <p>Try another search or clear your filters.</p>
          <button className="ef-btn" onClick={reset}>
            {copyText('common.clearFilters')}
          </button>
        </>
      ) : (
        children
      )}
    </div>
  );
}

export function Loading() {
  return (
    <div className="ef-loading" role="status" aria-label="Loading finance records" aria-busy="true">
      <div />
      <div />
      <div />
    </div>
  );
}

export function Failure({ message, retry }: { message: string; retry: () => void }) {
  const copyText = useTranslations();

  return (
    <div className="ef-error" role="alert">
      {message}
      <button className="ef-btn" onClick={retry}>
        <RefreshCw />
        {copyText('common.tryAgain')}
      </button>
    </div>
  );
}

export function downloadCsv(name: string, rows: (string | number)[][]) {
  const csv = rows
    .map((row) =>
      row
        .map((cell) => {
          const raw =
            typeof cell === 'string' && /^[\s]*[=+@-]/.test(cell) ? "'" + cell : String(cell);
          return '"' + raw.replace(/"/g, '""') + '"';
        })
        .join(',')
    )
    .join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' }));
  link.download = name + '.csv';
  link.click();
  URL.revokeObjectURL(link.href);
}

export function money(amount: number, currency = 'NGN') {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
}
