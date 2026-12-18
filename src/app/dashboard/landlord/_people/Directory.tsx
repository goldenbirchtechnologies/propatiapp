'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as Dialog from '@radix-ui/react-dialog';
import {
  ChevronDown,
  ChevronRight,
  Download,
  MessageSquare,
  SearchX,
  X,
  type LucideIcon,
} from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { csvCell } from '@/lib/tenant-payments';
import { root } from '../_portfolio/model';
import { s } from '../_portfolio/Workspace';
import d from './directory.module.css';

export { d };

export function Export({ onClick, disabled }: { onClick: () => void; disabled: boolean }) {
  const copyText = useTranslations();

  return (
    <button className={s.btn} onClick={onClick} disabled={disabled}>
      <Download size={16} />
      {copyText('common.exportCsv')}
    </button>
  );
}

export function downloadCsv(filename: string, rows: string[][]) {
  const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  link.download = filename + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function Picker({
  label,
  value,
  onChange,
  children,
  icon: Icon,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <label className={s.select}>
      {Icon && <Icon size={15} />}
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
      <ChevronDown size={15} />
    </label>
  );
}

export function Filters<T extends string>({
  items,
  value,
  onChange,
}: {
  items: [T, string, number][];
  value: T;
  onChange: (key: T) => void;
}) {
  const copyText = useTranslations();

  return (
    <div className={d.filters} role="group" aria-label={copyText('workspace.filterByStatus')}>
      {items.map(([key, label, n]) => (
        <button key={key} aria-pressed={key === value} onClick={() => onChange(key)}>
          {label}
          <span>{n}</span>
        </button>
      ))}
    </div>
  );
}

export function Identity({
  name,
  email,
  src,
}: {
  name: string;
  email?: string;
  src?: string | null;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <span className={d.identity}>
      <span className={d.avatar} aria-hidden>
        {src && !failed ? (
          <img src={src} alt="" onError={() => setFailed(true)} />
        ) : (
          name
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((p) => p[0])
            .join('')
            .toUpperCase()
        )}
      </span>
      <span>
        <strong>{name}</strong>
        {email && <small>{email}</small>}
      </span>
    </span>
  );
}

export function DetailHead({
  parent,
  name,
  email,
  src,
  status,
  children,
}: {
  parent: 'Tenants' | 'Applications';
  name: string;
  email: string;
  src?: string | null;
  status: ReactNode;
  children: ReactNode;
}) {
  const copyText = useTranslations();

  return (
    <header>
      <nav className={s.breadcrumb} aria-label={copyText('workspace.breadcrumb')}>
        <Link href={root + '/' + parent.toLowerCase()}>{parent}</Link>
        <ChevronRight size={14} />
        {parent === 'Tenants' ? 'Tenant profile' : copyText('sections.applicationDetails')}
      </nav>
      <div className={s.pageHead}>
        <div className={d.detailTitle}>
          <Identity name={name} src={src} />
          <div>
            <div className={s.inline}>
              <h1>{name}</h1>
              {status}
            </div>
            <a href={'mailto:' + email}>{email}</a>
          </div>
        </div>
        <div className={s.actions}>{children}</div>
      </div>
    </header>
  );
}

export function Message({
  tenantId,
  listingId,
  compact = false,
}: {
  tenantId: string;
  listingId?: string;
  compact?: boolean;
}) {
  const copyText = useTranslations();

  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function open() {
    setBusy(true);
    try {
      const response = await fetch('/api/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ participantId: tenantId, listingId }),
      });
      const result = await response.json();
      if (!response.ok || !result.data?.id)
        throw new Error(result.error || 'Could not open messages.');
      router.push(root + '/messages?conversationId=' + encodeURIComponent(result.data.id));
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Could not open messages.',
        variant: 'destructive',
      });
    } finally {
      setBusy(false);
    }
  }
  return (
    <button
      className={compact ? s.iconBtn : s.btn}
      title="Message tenant"
      aria-label="Message tenant"
      disabled={busy}
      onClick={open}
    >
      <MessageSquare size={16} />
      {!compact && (busy ? copyText('workflow.opening') : copyText('dashboard.message'))}
    </button>
  );
}

export function Blank({
  title,
  detail,
  icon: Icon,
  children,
  reset,
}: {
  title: string;
  detail: string;
  icon: LucideIcon;
  children?: ReactNode;
  reset?: () => void;
}) {
  const copyText = useTranslations();

  const Symbol = reset ? SearchX : Icon;
  return (
    <div className={d.blank} data-empty={!reset}>
      <svg viewBox="0 0 168 100" width="168" height="100" fill="none" aria-hidden="true">
        <ellipse cx="84" cy="90" rx="58" ry="5" fill="var(--subtle)" />
        <path
          d="M19 53h12m-6-6v12m108-32h12m-6-6v12M39 15h6m-3-3v6"
          stroke="var(--aqua)"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <rect
          x="39"
          y="27"
          width="69"
          height="62"
          rx="8"
          transform="rotate(-14 39 27)"
          fill="var(--tint)"
          stroke="var(--aqua)"
          strokeWidth="1.5"
        />
        <g transform="rotate(7 91 53)">
          <rect
            x="59"
            y="14"
            width="68"
            height="73"
            rx="10"
            fill="var(--paper)"
            stroke="var(--active)"
            strokeWidth="1.6"
          />
          <path d="M73 66h39M73 74h23" stroke="var(--aqua)" strokeWidth="3" strokeLinecap="round" />
          <Symbol x="77" y="25" size={32} color="var(--brand)" strokeWidth={1.65} />
        </g>
        <circle
          cx="124"
          cy="74"
          r="14"
          fill="var(--button)"
          stroke="var(--paper)"
          strokeWidth="3"
        />
        <path
          d="M119 74h10m-5-5v10"
          stroke="var(--on-button)"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      <h2>{reset ? 'No matching results' : title}</h2>
      <p>{reset ? 'Try a different search or clear your filters.' : detail}</p>
      {reset ? (
        <button className={s.btn} onClick={reset}>
          {copyText('common.clearFilters')}
        </button>
      ) : (
        children
      )}
    </div>
  );
}

export function Sheet({
  title,
  description,
  onClose,
  children,
  busy = false,
  wide = false,
  formFocusFallback,
}: {
  title: string;
  description: string;
  onClose: () => void;
  children: ReactNode;
  busy?: boolean;
  wide?: boolean;
  formFocusFallback?: string;
}) {
  const copyText = useTranslations();
  const opener = useRef<HTMLElement | null>(null);

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className={d.overlay}>
          <Dialog.Content
            className={`${s.workspace} ${d.sheet}`}
            data-wide={wide}
            aria-busy={busy || undefined}
            onOpenAutoFocus={(event) => {
              if (!formFocusFallback) return;
              opener.current = document.activeElement as HTMLElement | null;
              const first = (event.target as HTMLElement).querySelector<HTMLElement>('form :is(input, select):enabled');
              if (first) {
                event.preventDefault();
                first.focus({ preventScroll: true });
              }
            }}
            onCloseAutoFocus={(event) => {
              if (!formFocusFallback) return;
              event.preventDefault();
              const target = opener.current;
              if (target?.isConnected && !target.matches('body, :disabled')) target.focus({ preventScroll: true });
              else document.getElementById(formFocusFallback)?.focus({ preventScroll: true });
            }}
          >
            <header className={s.row}>
              <div className={s.grow}>
                <Dialog.Title>{title}</Dialog.Title>
                <Dialog.Description className={s.subtitle}>{description}</Dialog.Description>
              </div>
              <Dialog.Close className={s.iconBtn} aria-label={copyText('common.close')} disabled={busy}>
                <X size={18} />
              </Dialog.Close>
            </header>
            {children}
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
