'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import Link from 'next/link';
import { BookOpen, CheckCircle2, Clock, FileText, Printer, TriangleAlert } from 'lucide-react';
import {
  base,
  downloadCsv,
  Empty,
  ExportButton,
  Failure,
  Filters,
  Heading,
  Loading,
  Metric,
  money,
  SearchBox,
} from '../_finance/ui';
import { useFinanceData } from '../_finance/useFinanceData';

type Row = {
  id: string;
  reference: string;
  property: string;
  tenant: string | null;
  category: string;
  issued: string;
  due: string | null;
  status: string;
  amount: number;
};
type Status = 'all' | 'paid' | 'pending' | 'overdue';
const date = (s: string) =>
  new Date(s).toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
const pageSize = 10;
const columns = [
  'Reference',
  'Tenant',
  'Property',
  'Category',
  'Issued',
  'Due',
  'Amount (NGN)',
  'Status',
];
function monthStart(offset = 0) {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth() + offset, 1))
    .toISOString()
    .slice(0, 10);
}
function monthEnd(month: string) {
  const [year, number] = month.split('-').map(Number);
  return month ? new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10) : '';
}
function bucket(row: Row): Exclude<Status, 'all'> {
  return row.status === 'paid' || row.status === 'overdue' ? row.status : 'pending';
}
export default function StatementsClient() {
  const copyText = useTranslations();

  const [month, setMonth] = useState(() => monthStart().slice(0, 7));
  const [custom, setCustom] = useState(false);
  const [start, setStart] = useState(() => monthStart());
  const [end, setEnd] = useState(() => monthEnd(month));
  const [property, setProperty] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<Status>('all');
  const [page, setPage] = useState(1);
  const from = custom ? start : month ? month + '-01' : '';
  const to = custom ? end : monthEnd(month);
  const { organization, data, error, loading, retry } = useFinanceData<{ rows: Row[] }>(
    from,
    to,
    'statement'
  );
  const rows = data?.rows ?? [];
  const properties = [...new Set(rows.map((r) => r.property))];
  const scoped = rows.filter((r) => !property || r.property === property);
  const counts = { all: scoped.length, paid: 0, pending: 0, overdue: 0 };
  const sums = { all: 0, paid: 0, pending: 0, overdue: 0 };
  for (const row of scoped) {
    counts[bucket(row)]++;
    sums[bucket(row)] += row.amount;
    sums.all += row.amount;
  }
  const filtered = scoped.filter(
    (r) =>
      (status === 'all' || bucket(r) === status) &&
      [r.reference, r.tenant, r.category, r.property]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase())
  );
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(pages, page);
  function reset() {
    setStatus('all');
    setQuery('');
    setPage(1);
    setProperty('');
  }
  function exportRows() {
    downloadCsv('statement-' + from + '-' + to, [
      columns,
      ...filtered.map((r) => [
        r.reference,
        r.tenant ?? '',
        r.property,
        r.category,
        date(r.issued),
        r.due ? date(r.due) : '',
        r.amount,
        r.status,
      ]),
    ]);
  }
  const invalid = !from || !to || from > to;
  const table = (items: Row[]) => (
    <table data-records="">
      <thead>
        <tr>
          {columns.map((c) => (
            <th key={c}>{c}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {items.map((r) => (
          <tr key={r.id}>
            <td data-label="Reference">
              <b>{r.reference || '—'}</b>
            </td>
            <td data-label="Tenant">{r.tenant || '—'}</td>
            <td data-label="Property">{r.property}</td>
            <td data-label="Category">{r.category}</td>
            <td data-label="Issued">{date(r.issued)}</td>
            <td data-label="Due">{r.due ? date(r.due) : '—'}</td>
            <td data-label="Amount" className="font-bold">
              {money(r.amount)}
            </td>
            <td data-label="Status">
              <span className="ef-status" data-status={r.status}>
                {r.status}
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
  return (
    <div className="ef ef-statement">
      <Heading
        title="Account statements"
        description="Review bills issued during a period and their current payment status."
      >
        <ExportButton onClick={exportRows} disabled={!filtered.length} />
        <button
          className="ef-btn ef-primary"
          disabled={!filtered.length}
          onClick={() => window.print()}
        >
          <Printer />
          {copyText('operations.printSavePDF')}
        </button>
      </Heading>
      <section className="ef-panel">
        <div className="ef-tools">
          <h2>{organization?.name || 'Statement period'}</h2>
          <div className="ef-tabs">
            <button
              aria-pressed={!custom && month === monthStart().slice(0, 7)}
              onClick={() => {
                reset();
                setMonth(monthStart().slice(0, 7));
                setCustom(false);
              }}
            >
              {copyText('workspace.thisMonth')}
            </button>
            <button
              aria-pressed={!custom && month === monthStart(-1).slice(0, 7)}
              onClick={() => {
                reset();
                setMonth(monthStart(-1).slice(0, 7));
                setCustom(false);
              }}
            >
              Last month
            </button>
            <button
              aria-pressed={custom}
              onClick={() => {
                reset();
                setCustom(!custom);
              }}
            >
              Custom dates
            </button>
          </div>
          {custom ? (
            <>
              <input
                aria-label={copyText('common.from')}
                type="date"
                value={start}
                max={end}
                onChange={(e) => {
                  reset();
                  setStart(e.target.value);
                }}
              />
              <input
                aria-label={copyText('common.to')}
                type="date"
                min={start}
                value={end}
                onChange={(e) => {
                  reset();
                  setEnd(e.target.value);
                }}
              />
            </>
          ) : (
            <input
              aria-label="Statement month"
              type="month"
              value={month}
              onChange={(e) => {
                reset();
                setMonth(e.target.value);
              }}
            />
          )}
          <select
            aria-label={copyText('common.property')}
            value={property}
            onChange={(e) => {
              setProperty(e.target.value);
              setPage(1);
            }}
          >
            <option value="">{copyText('navigation.allProperties')}</option>
            {properties.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </div>
      </section>
      {!organization ? (
        <p>Select an organization to view statements.</p>
      ) : invalid ? (
        <p role="alert">Choose a valid date range.</p>
      ) : error ? (
        <Failure message={error} retry={retry} />
      ) : loading ? (
        <Loading />
      ) : (
        <>
          <section className="ef-metrics" aria-label="Statement totals">
            <Metric icon={FileText} label={copyText('common.issued')} value={money(sums.all)} />
            <Metric icon={CheckCircle2} label={copyText('common.paid')} value={money(sums.paid)} />
            <Metric icon={Clock} label={copyText('common.pending')} tone="warning" value={money(sums.pending)} />
            <Metric icon={TriangleAlert} label={copyText('common.overdue')} tone="bad" value={money(sums.overdue)} />
          </section>
          <section className="ef-panel">
            <div className="ef-tools">
              <SearchBox
                value={query}
                onChange={(v) => {
                  setQuery(v);
                  setPage(1);
                }}
                placeholder="Search tenant, property or reference"
              />
              <Filters<Status>
                value={status}
                onChange={(v) => {
                  setStatus(v);
                  setPage(1);
                }}
                options={[
                  ['all', 'All', counts.all],
                  ['paid', 'Paid', counts.paid],
                  ['pending', 'Pending', counts.pending],
                  ['overdue', 'Overdue', counts.overdue],
                ]}
              />
            </div>
            {filtered.length ? (
              <div className="ef-scroll">
                {table(filtered.slice((safePage - 1) * pageSize, safePage * pageSize))}
              </div>
            ) : (
              <Empty
                icon={BookOpen}
                title="No bills issued this period"
                reset={rows.length ? reset : undefined}
              >
                <p>
                  Choose a different period or review invoices in billing. Drafts and cancellations
                  are excluded.
                </p>
                <Link href={base + '/billing'} className="ef-btn">
                  View billing
                </Link>
              </Empty>
            )}
            {filtered.length > 0 && (
              <footer className="ef-footer">
                <Link href={base + '/ledger'} className="ef-btn">
                  {copyText('workflow.ledger')}
                </Link>
                <div className="ef-actions">
                  <button
                    className="ef-btn"
                    disabled={safePage === 1}
                    onClick={() => setPage(safePage - 1)}
                  >
                    {copyText('common.previous')}
                  </button>{' '}
                  {copyText('common.page')} {safePage} of {pages}{' '}
                  <button
                    className="ef-btn"
                    disabled={safePage === pages}
                    onClick={() => setPage(safePage + 1)}
                  >
                    {copyText('common.next')}
                  </button>
                </div>
              </footer>
            )}
          </section>
          <section className="ef-print">
            <h1>Account statement · {organization.name}</h1>
            <p>
              {copyText('common.issued')} {date(from)} – {date(to)} · {filtered.length} records ·{' '}
              {money(filtered.reduce((s, r) => s + r.amount, 0))}
            </p>
            {table(filtered)}
          </section>
        </>
      )}
    </div>
  );
}
