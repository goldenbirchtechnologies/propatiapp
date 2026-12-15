import { useTranslations, useLocale } from 'next-intl';
import type { ReactNode } from 'react';
import { ArrowUpRight, Search, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import MaintenanceNavigation from './MaintenanceNavigation';

export default function MaintenanceSectionFrame({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="mm">
      <header className="em-heading">
        <div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        {actions && <div className="em-actions">{actions}</div>}
      </header>
      <MaintenanceNavigation />
      {children}
    </main>
  );
}

export function Metric({
  label,
  value,
  icon: Icon,
  tone,
  children,
  href,
  onClick,
  selected,
}: {
  label: string;
  value: string | number;
  icon: LucideIcon;
  tone?: 'blue' | 'amber' | 'red';
  children?: ReactNode;
  href?: string;
  onClick?: () => void;
  selected?: boolean;
}) {
  const regionTag = useLocale() + '-NG';

  const body = (
    <>
      <span>
        <Icon size={16} aria-hidden />
        {label}
        {href && <ArrowUpRight size={14} aria-hidden />}
      </span>
      <strong>{value.toLocaleString(regionTag)}</strong>
    </>
  );
  return (
    <div className="mm-stat" data-tone={tone}>
      {href ? (
        <Link href={href}>{body}</Link>
      ) : onClick ? (
        <button type="button" aria-pressed={selected} onClick={onClick}>
          {body}
        </button>
      ) : (
        <div>{body}</div>
      )}
      {children && <footer>{children}</footer>}
    </div>
  );
}

export function Period({
  value,
  onChange,
  allowAll = false,
  label = 'Reporting period',
}: {
  value: string;
  onChange: (value: string) => void;
  allowAll?: boolean;
  label?: string;
}) {
  const copyText = useTranslations();

  return (
    <select
      className="mm-period"
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="30">{copyText('common.last30Days')}</option>
      <option value="90">Last 90 days</option>
      <option value="365">Last 12 months</option>
      {allowAll && <option value="all">All records</option>}
    </select>
  );
}

export function Empty({
  icon: Icon,
  title,
  description,
  children,
  reset,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  children?: ReactNode;
  reset?: () => void;
}) {
  const copyText = useTranslations();

  const Symbol = reset ? Search : Icon;
  return (
    <div className="mm-empty">
      <div className="mm-art" aria-hidden>
        <div>
          <i />
          <i />
          <i />
        </div>
        <span>
          <Symbol size={22} strokeWidth={1.9} />
        </span>
      </div>
      <h3>{reset ? 'No matching records' : title}</h3>
      <p>{reset ? 'Try a different search or clear your filters.' : description}</p>
      {reset ? (
        <Button variant="outline" onClick={reset}>
          {copyText('common.clearFilters')}
        </Button>
      ) : (
        children
      )}
    </div>
  );
}

export function Editor({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value) onClose();
      }}
    >
      <DialogContent className="mm-editor max-w-xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
