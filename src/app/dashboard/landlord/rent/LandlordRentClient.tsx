'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import Link from 'next/link';
import {
  CalendarDays,
  Clock3,
  CalendarClock,
  ShieldCheck,
  Wallet,
  ArrowRight,
  SlidersHorizontal,
} from 'lucide-react';
import { currentMonth } from '@/lib/tenant-payments';
import { PageHead, SearchBox, Stats, Status, s } from '../_portfolio/Workspace';
import { date, label, money, root } from '../_portfolio/model';
import { Filter, Pager, Unavailable, pageSize } from '../_rental/Shared';
import r from '../_rental/rental.module.css';
import { PaymentExport, PaymentList, paymentTotal } from '../_rental/PaymentList';
import type { Payments } from '../_rental/payments';

export type UpcomingRentRow = {
  id: string;
  property: string;
  tenant: string;
  amount: number;
  dueDate: string;
  status: string;
};

const initial = { query: '', status: '', type: '', start: '', end: '' };
export default function LandlordRentClient({
  payments,
  upcomingRent,
}: {
  payments: Payments;
  upcomingRent: UpcomingRentRow[];
}) {
  const copyText = useTranslations();

  const [filters, setFilters] = useState(initial);
  const [dates, setDates] = useState(false);
  const [page, setPage] = useState(1);
  const change = (values: Partial<typeof filters>) => {
    setPage(1);
    setFilters({ ...filters, ...values });
  };
  const filtered = Object.values(filters).some(Boolean);
  const rows = payments ?? [];
  const results = rows.filter(
    (row) =>
      (!filters.status || row.status === filters.status) &&
      (!filters.type || row.type === filters.type) &&
      (!filters.start || row.date >= filters.start) &&
      (!filters.end || row.date <= filters.end) &&
      [row.property, row.tenant, row.reference]
        .join(' ')
        .toLowerCase()
        .includes(filters.query.trim().toLowerCase()),
  );
  const month = currentMonth();
  const reset = () => change(initial);
  const rent = rows.filter((row) => row.type === 'rent');
  return (
    <div className={`${s.workspace} ${r.workspace}`}>
      <PageHead
        title={copyText('navigation.rentCollection')}
        description="Review payments, download receipts and check what’s due next."
        actions={<PaymentExport rows={results} />}
      />
      {payments === null ? (
        <Unavailable />
      ) : (
        <>
          <Stats
            items={[
              {
                title: 'Rent released',
                value: money(paymentTotal(rent, 'released')),
                icon: Wallet,
              },
              {
                title: 'In escrow',
                value: money(paymentTotal(rent, 'in_escrow')),
                icon: ShieldCheck,
              },
              {
                title: 'Pending payments',
                value: rent.filter((row) => row.status === 'pending').length,
                icon: Clock3,
              },
              {
                title: 'Released this month',
                value: money(
                  paymentTotal(
                    rent.filter((row) => row.date.startsWith(month)),
                    'released',
                  ),
                ),
                icon: CalendarDays,
              },
            ]}
          />
          <section className={r.directory}>
            <div className={r.heading}>
              <h2>
                {copyText('workspace.paymentHistory')} <span>{results.length}</span>
              </h2>
              {filtered && (
                <button className={s.link} onClick={reset}>
                  {copyText('common.clearFilters')}
                </button>
              )}
            </div>
            <div className={r.toolbar}>
              <SearchBox
                placeholder={copyText('operations.searchPayments')}
                query={filters.query}
                setQuery={(query) => change({ query })}
              />
              <Filter
                label={copyText('common.paymentStatus')}
                value={filters.status}
                onChange={(status) => change({ status })}
              >
                <option value="">{copyText('common.allStatuses')}</option>
                {['released', 'in_escrow', 'pending', 'failed', 'refunded', 'commission_held'].map(
                  (v) => (
                    <option key={v} value={v}>
                      {label(v)}
                    </option>
                  ),
                )}
              </Filter>
              <Filter
                label={copyText('operations.paymentType')}
                value={filters.type}
                onChange={(type) => change({ type })}
              >
                <option value="">{copyText('common.allTypes')}</option>
                <option value="rent">{copyText('navigation.rent')}</option>
                <option value="caution">{copyText('common.cautionDeposit')}</option>
                <option value="service_charge">{copyText('common.serviceCharge')}</option>
              </Filter>
              <button className={s.btn} aria-expanded={dates} onClick={() => setDates(!dates)}>
                <SlidersHorizontal size={15} />
                {filters.start || filters.end ? 'Dates applied' : 'Date range'}
              </button>
            </div>
            {dates && (
              <div className={r.dates}>
                <label>
                  {copyText('common.from')}
                  <input
                    type="date"
                    max={filters.end}
                    value={filters.start}
                    onChange={(e) => change({ start: e.target.value })}
                  />
                </label>
                <label>
                  {copyText('common.to')}
                  <input
                    type="date"
                    min={filters.start}
                    value={filters.end}
                    onChange={(e) => change({ end: e.target.value })}
                  />
                </label>
              </div>
            )}
            <PaymentList
              rows={results.slice((page - 1) * pageSize, page * pageSize)}
              reset={filtered ? reset : undefined}
            />
            <Pager total={results.length} page={page} setPage={setPage} />
          </section>
        </>
      )}
      <section className={r.directory}>
        <div className={r.heading}>
          <h2>
            <CalendarClock size={18} />
            Rent schedule
          </h2>
          <Link href={root + '/financials/overdue'} className={s.link}>
            View arrears <ArrowRight size={15} />
          </Link>
        </div>
        {upcomingRent.length === 0 ? (
          <div className={r.notice}>
            Upcoming rent dates will appear here once a lease has a payment schedule.
          </div>
        ) : (
          <div className={r.scroll}>
            <table className={r.table}>
              <thead>
                <tr>
                  <th>{copyText('navigation.tenant')}</th>
                  <th>{copyText('common.property')}</th>
                  <th>{copyText('common.dueDate')}</th>
                  <th>{copyText('common.status')}</th>
                  <th>{copyText('common.amount')}</th>
                </tr>
              </thead>
              <tbody>
                {upcomingRent.map((item) => (
                  <tr key={item.id}>
                    <td data-label="Tenant">{item.tenant}</td>
                    <td data-label="Property">{item.property}</td>
                    <td data-label="Due date">{date(item.dueDate)}</td>
                    <td data-label="Status">
                      <Status value={item.status} />
                    </td>
                    <td data-label="Amount">
                      <strong>{money(item.amount)}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
