'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import Link from 'next/link';
import {
  CalendarClock,
  CircleCheck,
  Clock3,
  Mail,
  ReceiptText,
  Search,
  Users,
} from 'lucide-react';
import { PageHead, SearchBox, Stats, s } from '../../_portfolio/Workspace';
import { count, date, money, root } from '../../_portfolio/model';
import { Blank, Export, Filter, Pager, Segments, pageSize } from '../../_rental/Shared';
import r from '../../_rental/rental.module.css';

type Row = {
  id: string;
  kind: string;
  amount: number;
  dueDate: string;
  days: number;
  reminded: boolean | null;
  tenantId: string;
  email: string;
  tenant: string;
  property: string;
};
const total = (rows: Row[]) => money(rows.reduce((sum, row) => sum + row.amount, 0));
const reminder = (row: Row) =>
  row.reminded === null ? 'Unknown' : row.reminded ? 'Sent' : 'Not sent';
const initial = { age: '', kind: 'All', query: '', reminder: '' };
export default function Arrears({ rows }: { rows: Row[] }) {
  const copyText = useTranslations();

  const [filters, setFilters] = useState(initial);
  const [page, setPage] = useState(1);
  function change(patch: Partial<typeof initial>) {
    setPage(1);
    setFilters({ ...filters, ...patch });
  }
  const early = rows.filter((row) => row.days < 30);
  const late = rows.filter((row) => row.days >= 30);
  const results = rows.filter(
    (row) =>
      (filters.kind === 'All' || row.kind === filters.kind) &&
      (!filters.reminder || reminder(row) === filters.reminder) &&
      (!filters.age ||
        filters.age === (row.days < 30 ? 'early' : row.days <= 60 ? 'late' : 'old')) &&
      (row.tenant + ' ' + row.property).toLowerCase().includes(filters.query.trim().toLowerCase()),
  );
  return (
    <div className={`${s.workspace} ${r.workspace}`}>
      <PageHead
        title={copyText('navigation.arrears')}
        description="Review overdue rent and lease invoices, starting with the oldest."
        actions={
          <Export
            name="arrears"
            rows={[
              ['Tenant', 'Property', 'Type', 'Amount (NGN)', 'Due', 'Days overdue', 'Reminder'],
              ...results.map((row) => [
                row.tenant,
                row.property,
                row.kind,
                row.amount,
                row.dueDate,
                row.days,
                reminder(row),
              ]),
            ]}
          />
        }
      />
      <Stats
        items={[
          {
            title: 'Total overdue',
            value: total(rows),
            icon: ReceiptText,
            note: count(rows.length, 'record'),
          },
          {
            title: 'Under 30 days',
            value: total(early),
            icon: Clock3,
            note: count(early.length, 'record'),
          },
          {
            title: '30 days or more',
            value: total(late),
            icon: CalendarClock,
            note: count(late.length, 'record'),
          },
          {
            title: 'Tenants affected',
            value: new Set(rows.map((row) => row.tenantId)).size,
            icon: Users,
            note: 'Across all properties',
          },
        ]}
      />
      <section className={r.directory}>
        <Segments
          value={filters.kind}
          onChange={(kind) => change({ kind, reminder: '' })}
          items={['All', 'Rent', 'Invoice'].map((kind) => ({
            label: kind === 'Invoice' ? 'Invoices' : kind,
            value: kind,
            count: kind === 'All' ? rows.length : rows.filter((row) => row.kind === kind).length,
          }))}
        />
        {!!rows.length && (
          <div className={r.toolbar}>
            <SearchBox
              query={filters.query}
              setQuery={(query) => change({ query })}
              placeholder="Search tenant or property"
            />
            <Filter label="Days overdue" value={filters.age} onChange={(age) => change({ age })}>
              <option value="">Any duration</option>
              <option value="early">Under 30 days</option>
              <option value="late">30–60 days</option>
              <option value="old">Over 60 days</option>
            </Filter>
            {filters.kind !== 'Invoice' && (
              <Filter
                label="Reminder status"
                value={filters.reminder}
                onChange={(reminder) => change({ reminder })}
              >
                <option value="">All reminders</option>
                <option>Sent</option>
                <option>Not sent</option>
                <option>Unknown</option>
              </Filter>
            )}
          </div>
        )}
        {!rows.length ? (
          <Blank
            icon={CircleCheck}
            title="No overdue payments"
            detail="There are no overdue rent schedules or lease invoices to follow up on."
          >
            <Link className={s.btn} href={root + '/rent'}>
              View rent schedule
            </Link>
          </Blank>
        ) : !results.length ? (
          <Blank
            icon={Search}
            title={copyText('operations.noMatchingPayments')}
            detail="Try changing the duration or tenant name."
          >
            <button className={s.btn} onClick={() => change(initial)}>
              {copyText('common.clearFilters')}
            </button>
          </Blank>
        ) : (
          <div className={r.scroll}>
            <table className={r.table}>
              <thead>
                <tr>
                  <th>Tenant / property</th>
                  <th>{copyText('common.type')}</th>
                  <th>{copyText('common.dueDate')}</th>
                  <th>{copyText('common.overdue')}</th>
                  <th>{copyText('common.amount')}</th>
                  <th>Reminder</th>
                  <th>{copyText('common.contact')}</th>
                </tr>
              </thead>
              <tbody>
                {results.slice((page - 1) * pageSize, page * pageSize).map((row) => (
                  <tr key={row.kind + row.id}>
                    <td data-label="Tenant / property">
                      <strong>{row.tenant}</strong>
                      <small>{row.property}</small>
                    </td>
                    <td data-label="Type">{row.kind}</td>
                    <td data-label="Due date">{date(row.dueDate)}</td>
                    <td data-label="Overdue">
                      <span className={s.status} data-tone={row.days >= 30 ? 'red' : 'amber'}>
                        {count(row.days, 'day')}
                      </span>
                    </td>
                    <td data-label="Amount">
                      <strong>{money(row.amount)}</strong>
                    </td>
                    <td data-label="Reminder">{reminder(row)}</td>
                    <td data-label="Contact">
                      <a
                        href={'mailto:' + row.email}
                        aria-label={'Email ' + row.tenant}
                        className={s.btn}
                      >
                        <Mail size={16} />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager total={results.length} page={page} setPage={setPage} />
      </section>
    </div>
  );
}
