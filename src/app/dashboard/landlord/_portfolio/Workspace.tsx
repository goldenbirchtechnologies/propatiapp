'use client';

import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import * as Tabs from '@radix-ui/react-tabs';
import {
  ArrowUpRight,
  ChevronRight,
  CircleCheck,
  Clock3,
  Landmark,
  MapPin,
  Search,
  type LucideIcon,
} from 'lucide-react';
import Architecture from './Architecture';
import {
  count,
  date,
  label,
  money,
  root,
  propertiesPath,
  propertyPath,
  type EventItem,
  type Payment,
} from './model';
import s from './workspace.module.css';

export { s };

export function Cover({
  src,
  category,
  name,
  unit = false,
}: {
  src?: string | null;
  category: string;
  name: string;
  unit?: boolean;
}) {
  const [failed, setFailed] = useState('');
  return src && src !== failed ? (
    <img src={src} alt={name} onError={() => setFailed(src)} />
  ) : (
    <Architecture category={category} unit={unit} />
  );
}

export function PageHead({
  title,
  description,
  status,
  actions,
  parent,
}: {
  title: string;
  description: string;
  status?: ReactNode;
  actions: ReactNode;
  parent?: { id: string; name: string };
}) {
  const copyText = useTranslations();

  return (
    <header className={s.pageHead}>
      <div className="min-w-0">
        {status && (
          <nav aria-label={copyText('workspace.breadcrumb')} className={s.breadcrumb}>
            <Link href={propertiesPath}>{copyText('navigation.myProperties')}</Link>
            <ChevronRight size={13} />
            {parent && (
              <>
                <Link href={propertyPath(parent.id)}>{parent.name}</Link>
                <ChevronRight size={13} />
              </>
            )}
            <span>{parent ? copyText('sections.unitDetails') : copyText('common.propertyDetails')}</span>
          </nav>
        )}
        <div className={s.inline}>
          <h1>{title}</h1>
          {status}
        </div>
        <p className={s.subtitle}>
          {status && <MapPin size={15} />}
          {description}
        </p>
      </div>
      <div className={s.actions}>{actions}</div>
    </header>
  );
}

export function Panel({
  title,
  action,
  children,
  icon: Icon,
  className = '',
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  icon?: LucideIcon;
  className?: string;
}) {
  return (
    <section className={`${s.panel} ${className}`}>
      <div className={s.panelHead}>
        <h2>
          {Icon && <Icon size={18} />}
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Status({ value, text }: { value: string; text?: string }) {
  const tone = [
    'active',
    'released',
    'fully_signed',
    'verified',
    'approved',
    'certified',
    'available',
    'resolved',
  ].includes(value)
    ? 'green'
    : [
          'in_progress',
          'open',
          'pending',
          'submitted',
          'reserved',
          'maintenance',
          'assigned',
          'in_escrow',
        ].includes(value)
      ? 'amber'
      : ['failed', 'rejected', 'overdue'].includes(value)
        ? 'red'
        : value === 'occupied'
          ? 'blue'
          : 'gray';
  return (
    <span className={s.status} data-tone={tone}>
      {text || label(value)}
    </span>
  );
}

export function Empty({
  title,
  detail,
  action,
  icon: Icon = CircleCheck,
}: {
  title: string;
  detail?: string;
  action?: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <div className={s.empty}>
      <Icon size={24} />
      <strong>{title}</strong>
      {detail && <p>{detail}</p>}
      {action}
    </div>
  );
}

export function Stats({
  items,
}: {
  items: { title: string; value: ReactNode; icon: LucideIcon; href?: string; note?: string }[];
}) {
  return (
    <div className={s.stats}>
      {items.map(({ title, value, icon: Icon, href, note }) => {
        const content = (
          <>
            <span className={s.statLabel}>
              <Icon size={17} />
              {title}
              {href && <ArrowUpRight size={14} />}
            </span>
            <strong>{value}</strong>
            {note && <small>{note}</small>}
          </>
        );
        return href ? (
          <Link key={title} href={href}>
            {content}
          </Link>
        ) : (
          <div key={title}>{content}</div>
        );
      })}
    </div>
  );
}

export function SearchBox({
  query,
  setQuery,
  placeholder,
}: {
  query: string;
  setQuery: (v: string) => void;
  placeholder: string;
}) {
  return (
    <label className={s.search}>
      <Search size={16} />
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
    </label>
  );
}

export function Sections({
  items,
  tab,
  onChange,
}: {
  items: Record<string, ReactNode>;
  tab: string;
  onChange: (value: string) => void;
}) {
  const copyText = useTranslations();

  return (
    <Tabs.Root value={tab} onValueChange={onChange} activationMode="manual">
      <Tabs.List aria-label={copyText('common.details')} className={s.tabs}>
        {Object.keys(items).map((name) => (
          <Tabs.Trigger key={name} value={name}>
            {name}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      {Object.entries(items).map(([name, body]) => (
        <Tabs.Content key={name} value={name} className={s.tabBody}>
          {body}
        </Tabs.Content>
      ))}
    </Tabs.Root>
  );
}

export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className={s.facts}>
      {items.map(([key, value]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Activity({ items, limit = 20 }: { items: EventItem[]; limit?: number }) {
  if (!items.length) return <Empty icon={Clock3} title="No recent activity" />;
  return (
    <ol className={s.timeline}>
      {[...items]
        .sort((a, b) => b.at.localeCompare(a.at))
        .slice(0, limit)
        .map(({ title, detail, at, href }, i) => (
          <li key={i}>
            <div>
              <strong>{href ? <Link href={href}>{title}</Link> : title}</strong>
              <small>{detail}</small>
            </div>
            <time dateTime={at}>{date(at)}</time>
          </li>
        ))}
    </ol>
  );
}

export function Payments({ rows }: { rows: Payment[] }) {
  const copyText = useTranslations();

  const released = rows.filter((p) => p.status === 'released');
  const total = released.reduce((sum, p) => sum + p.amount, 0);
  return (
    <Panel
      title={copyText('workspace.paymentHistory')}
      icon={Landmark}
      action={
        <Link className={s.link} href={root + '/financials'}>
          {copyText('navigation.financials')} <ArrowUpRight size={15} />
        </Link>
      }
    >
      <div className={s.amount}>
        {money(total)} <small>from {count(released.length, 'released payment')}</small>
      </div>
      {rows.length ? (
        rows.map((p) => (
          <div key={p.id} className={s.row}>
            <div className={s.grow}>
              <strong>{p.description || label(p.type)}</strong>
              <small>{date(p.at)}</small>
            </div>
            <Status value={p.status} />
            <strong>{money(p.amount)}</strong>
          </div>
        ))
      ) : (
        <Empty title="No payments recorded" detail="Payments linked to this record will appear here." />
      )}
    </Panel>
  );
}
