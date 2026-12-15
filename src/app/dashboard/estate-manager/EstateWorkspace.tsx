import type { ReactNode } from 'react';
import { ArrowRight, FileSignature, Files, Search, Store, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import './workspace.css';

export function WorkspaceHeading({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <header className="em-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children && <div className="em-actions">{children}</div>}
    </header>
  );
}

export function Metric({
  icon: Icon,
  label,
  value,
  detail,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  value: string | number;
  detail?: string;
  tone?: 'warning' | 'negative';
}) {
  return (
    <div data-tone={tone}>
      <dt>
        <Icon size={18} aria-hidden />
        {label}
      </dt>
      <dd>
        {value}
        {detail && <small>{detail}</small>}
      </dd>
    </div>
  );
}

export function RecordSearch({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="ew-search">
      <Search size={17} aria-hidden />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

export function EmptyRecords({
  kind,
  title,
  description,
  href,
  action,
}: {
  kind: 'agreements' | 'commercial' | 'negotiation';
  title: string;
  description: string;
  href: string;
  action: string;
}) {
  const Icon = { agreements: FileSignature, commercial: Store, negotiation: Files }[kind];
  return (
    <div className="ew-empty">
      <svg
        aria-hidden
        viewBox="0 0 152 94"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <ellipse cx="76" cy="86" rx="62" ry="4" fill="currentColor" opacity=".09" stroke="none" />
        <path
          d="M11 80h130M18 80V44l12-8 14 8v36m-19-29v5m9-5v5m-9 8v5m9-5v5m72 11V29h22v51m-7-43v5m0 6v5m0 6v5"
          opacity=".3"
        />
        <rect
          x="38"
          y="18"
          width="55"
          height="62"
          rx="6"
          fill="var(--ew-tint)"
          transform="rotate(-12 65 49)"
        />
        <rect x="54" y="10" width="56" height="70" rx="6" fill="var(--card)" transform="rotate(6 82 45)" />
        <g transform="rotate(6 82 45)">
          <Icon x="68" y="21" width="28" height="28" strokeWidth="1.5" />
          <path d="M66 58h32m-32 8h21" opacity=".55" />
        </g>
        <path d="M23 16v10m-5-5h10m102-10v8m-4-4h8m2 43v6m-3-3h6" stroke="#d69c44" />
      </svg>
      <h2>{title}</h2>
      <p>{description}</p>
      <Link className="ew-link" href={href}>
        {action}
        <ArrowRight size={16} />
      </Link>
    </div>
  );
}
