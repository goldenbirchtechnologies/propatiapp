'use client';

import { useTranslations } from 'next-intl';
import { useState, useEffect, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowRight, CircleAlert, type LucideIcon, Search } from 'lucide-react';
import { getWorkspaceTabs } from '@/lib/workspace-navigation';
import { PageHead, Status, s } from '../_portfolio/Workspace';
import { label, root } from '../_portfolio/model';
import { Blank, Filter, Pager, pageSize } from '../_rental/Shared';
import r from '../_rental/rental.module.css';
import f from './finance.module.css';

export { s, r, f };
export const finance = root + '/financials';

export function Finance({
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
  const pathname = usePathname() || finance;
  const router = useRouter();
  const { tabs } = getWorkspaceTabs('landlord', pathname);
  const current =
    tabs.find((t) => t.href === pathname) ?? tabs.find((t) => t.href === finance + '/invoices');
  return (
    <div className={[s.workspace, r.workspace, f.page].join(' ')}>
      <div className={f.mobileNav}>
        <Filter
          label="Finance sections"
          value={current?.href ?? ''}
          onChange={(href) => router.push(href)}
        >
          {tabs.map((tab) => (
            <option key={tab.href} value={tab.href}>
              Finance / {tab.label}
            </option>
          ))}
        </Filter>
      </div>
      <PageHead title={title} description={description} actions={actions} />
      {children}
    </div>
  );
}

export function Engraving() {
  return (
    <svg
      className={f.engraving}
      viewBox="0 0 300 180"
      preserveAspectRatio="none"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth=".85"
    >
      {Array.from({ length: 34 }, (_, i) => (
        <path
          key={i}
          d={`M -10 ${148 + i * 2} C 110 ${210 - i * 4}, 150 ${-15 + i * 7}, 320 ${26 + i * 3}`}
        />
      ))}
    </svg>
  );
}

type Metric = [title: string, value: ReactNode, icon: LucideIcon, note: ReactNode];
export function Summary({ items }: { items: Metric[] }) {
  return (
    <dl className={f.summary}>
      {items.map(([title, value, Icon, note], i) => (
        <div key={title}>
          {i === 0 && <Engraving />}
          <dt>
            <Icon size={17} aria-hidden />
            {title}
          </dt>
          <dd>
            <strong>{value}</strong>
            <small>{note}</small>
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function Ledger({
  columns,
  rows,
  empty,
}: {
  columns: string[];
  rows: { id: string; cells: ReactNode[] }[];
  empty: ReactNode;
}) {
  const [page, setPage] = useState(1);
  const current = Math.min(page, Math.ceil(rows.length / pageSize));
  const first = rows[0]?.id;
  useEffect(() => setPage(1), [first, rows.length]);
  if (!rows.length) return <>{empty}</>;
  return (
    <>
      <div className={r.scroll}>
        <table className={r.table}>
          <thead>
            <tr>
              {columns.map((col) => (
                <th scope="col" key={col}>
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice((current - 1) * pageSize, current * pageSize).map((row) => (
              <tr key={row.id}>
                {row.cells.map((cell, i) => (
                  <td data-label={columns[i]} key={columns[i]}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager total={rows.length} page={current} setPage={setPage} />
    </>
  );
}

export function NoMatches({ reset }: { reset: () => void }) {
  const copyText = useTranslations();

  return (
    <Blank icon={Search} title={copyText('operations.noMatches')} detail="Try a different search or clear your filters.">
      <button className={s.btn} onClick={reset}>
        {copyText('common.clearFilters')}
      </button>
    </Blank>
  );
}

export function Result({
  state,
  children,
}: {
  state: { loading: boolean; error: string; retry: () => void };
  children: ReactNode;
}) {
  const copyText = useTranslations();

  if (state.loading)
    return (
      <div role="status" className={f.skeleton}>
        <span className="sr-only">Loading financial records…</span>
        <i />
        <i />
        <i />
      </div>
    );
  if (state.error)
    return (
      <div role="alert" className={s.panel}>
        <div className={s.inline}>
          <CircleAlert size={18} />
          <strong className={s.grow}>{state.error}</strong>
          <button className={s.btn} onClick={state.retry}>
            {copyText('common.tryAgain')} <ArrowRight size={16} />
          </button>
        </div>
      </div>
    );
  return <>{children}</>;
}

export function PaymentStatus({ value }: { value: string }) {
  return (
    <Status
      value={
        ['paid', 'success', 'completed'].includes(value)
          ? 'released'
          : value === 'sent'
            ? 'pending'
            : value
      }
      text={label(value)}
    />
  );
}

export function useRecords<T>(url: string, empty: T, message: string) {
  const [data, setData] = useState<T>(empty);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    fetch(url, { cache: 'no-store', signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw Error();
        const json = await res.json();
        const records = json.items ?? json.data;
        if (records == null || json.success === false) throw Error();
        if (!controller.signal.aborted) setData(records);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [url, attempt, message]);
  return { data, loading, error, retry: () => setAttempt((n) => n + 1) };
}
