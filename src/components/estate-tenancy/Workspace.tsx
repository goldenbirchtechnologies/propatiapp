import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { AlertCircle, ChevronDown, Search, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import './workspace.css';

export const base = '/dashboard/estate-manager';

export function Workspace({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="tenancy">
      <header className="em-heading">
        <div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        {actions && <div className="em-actions">{actions}</div>}
      </header>
      {children}
    </div>
  );
}

type Metric = {
  label: string;
  value: number | string;
  icon: LucideIcon;
  tone?: 'blue' | 'amber' | 'red' | 'violet';
  selected?: boolean;
  onClick?: () => void;
};

export function Summary({ items }: { items: Metric[] }) {
  return (
    <div role="group" aria-label="Summary" className="tn-summary" data-count={items.length}>
      {items.map(({ label, value, icon: Icon, tone, selected, onClick }) => {
        const metric = (
          <>
            <Icon aria-hidden size={18} data-tone={tone} />
            <span>{label}</span>
            <strong>{value}</strong>
          </>
        );
        return onClick ? (
          <button type="button" key={label} aria-pressed={selected} onClick={onClick}>
            {metric}
          </button>
        ) : (
          <div key={label}>{metric}</div>
        );
      })}
    </div>
  );
}

export function Panel({
  title,
  count,
  tools,
  children,
}: {
  title: string;
  count?: number;
  tools?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="tn-panel">
      <header className="em-tools">
        <h2>
          {title}
          {count !== undefined && <small aria-live="polite">{count}</small>}
        </h2>
        {tools}
      </header>
      {children}
    </section>
  );
}

export function SearchField({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (q: string) => void;
  placeholder: string;
}) {
  return (
    <label className="tn-search">
      <Search aria-hidden size={16} />
      <input
        type="search"
        aria-label={placeholder}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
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
    <div className="tn-filter">
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
      <ChevronDown aria-hidden size={15} />
    </div>
  );
}

export function Empty({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="tn-empty">
      <svg
        className="tn-scene"
        viewBox="0 0 180 104"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d="M22 90a67 67 0 0 1 134 0" fill="var(--em-soft)" stroke="none" />
        <path d="M10 89h159M35 96h34m16 0h60M18 49h20m-10-6h10m84-12h23m-12-6h5" opacity=".35" />
        <circle cx="51" cy="26" r="7" fill="#f6c36a" stroke="none" />
        <path d="M63 89V18l42-10v81Z" fill="var(--card)" />
        <path d="M105 8l16 9v72h-16zM45 89V50l31-6v45Z" fill="var(--em-soft)" />
        <path d="M42 50l34-7 12 5v41H76V43M60 18l46-11 18 10M112 24v48" />
        {[0, 1, 2].map((i) => (
          <path
            key={i}
            transform={`translate(0 ${i * 12})`}
            d="M83 23h5v6h-5zM94 23h5v6h-5zM51 55h5v6h-5zM63 55h5v6h-5z"
            fill="currentColor"
            fillOpacity=".23"
            strokeWidth="1"
          />
        ))}
        <path d="M91 89V72h9v17M32 82C11 80 30 41 35 59c4 12 9 21-3 23Z" fill="var(--card)" />
        <path d="M32 89V70m0 8-4-5M18 88q2-7 9-3m8 2q3-9 9-4" />
        <circle cx="132" cy="70" r="25" fill="#006954" stroke="var(--card)" strokeWidth="4" />
        <Icon x="120" y="58" size={24} color="white" strokeWidth={1.9} />
      </svg>
      <h3>{title}</h3>
      <p>{description}</p>
      {children && <div className="em-actions">{children}</div>}
    </div>
  );
}

export function NoResults({ reset }: { reset: () => void }) {
  const copyText = useTranslations();

  return (
    <Empty
      icon={Search}
      title={copyText('operations.noMatchingRecords')}
      description="Try a different search or clear your filters."
    >
      <Button variant="outline" onClick={reset}>
        {copyText('common.clearFilters')}
      </Button>
    </Empty>
  );
}

export function LoadError({ message, retry }: { message: string; retry: () => void }) {
  const copyText = useTranslations();

  return (
    <div role="alert" className="tn-panel flex flex-wrap items-center gap-3 p-5 text-sm">
      <AlertCircle size={18} className="text-red-600" />
      {message}
      <Button variant="outline" onClick={retry}>
        {copyText('common.tryAgain')}
      </Button>
    </div>
  );
}

export function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading records" className="space-y-5 motion-safe:animate-pulse">
      <div className="h-16 w-2/5 rounded-xl bg-muted" />
      <div className="h-24 rounded-xl bg-muted" />
      <div className="h-72 rounded-xl bg-muted" />
    </div>
  );
}
